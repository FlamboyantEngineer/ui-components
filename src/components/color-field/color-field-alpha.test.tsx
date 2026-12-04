import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { UiProvider } from '../../core/provider.js';
import { ColorField, type ColorFieldProps } from './color-field.js';

function Theme(props: Omit<ColorFieldProps, 'label' | 'name'>) {
  return (
    <form aria-label="Theme">
      <ColorField {...props} label="Tint" name="tint" />
    </form>
  );
}

function themeForm() {
  return elementOf(screen.getByRole('form', { name: 'Theme' }), 'HTMLFormElement');
}

async function openPicker(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /^Tint\b/ }));
  return screen.findByRole('dialog', { name: 'Tint' });
}

function alphaInput(dialog: HTMLElement) {
  return within(dialog).getByRole('textbox', { name: 'Alpha' });
}

function alphaSlider(dialog: HTMLElement) {
  return within(dialog).getByRole('slider', { name: 'Alpha' });
}

function expectAlpha(dialog: HTMLElement, display: string) {
  expect(alphaInput(dialog)).toHaveValue(display);
  expect(alphaSlider(dialog)).toHaveAttribute('aria-valuetext', display);
}

describe('ColorField alpha scale', () => {
  it('UIC-COLOR-FIELD-3.5 changes the open picker scale without rounding the stored alpha on blur', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const props = { defaultValue: '#3366997f', allowsTransparency: true, onChange };
    const { rerender } = render(<Theme {...props} />);
    const form = themeForm();
    const dialog = await openPicker(user);
    expect(alphaInput(dialog)).toHaveValue('50%');

    rerender(<Theme {...props} alphaScale="byte" />);
    expectAlpha(dialog, '127');
    rerender(<Theme {...props} alphaScale="normalized" />);
    expectAlpha(dialog, '0.50');
    await user.click(alphaInput(dialog));
    await user.click(within(dialog).getByRole('textbox', { name: 'Hex color' }));
    expect(alphaInput(dialog)).not.toHaveFocus();
    expect(new FormData(form).get('tint')).toBe('#3366997f');

    rerender(<Theme {...props} alphaScale="byte" />);
    expect(screen.getByRole('dialog', { name: 'Tint' })).toBe(dialog);
    expectAlpha(dialog, '127');
    await user.click(alphaInput(dialog));
    rerender(<Theme {...props} alphaScale="normalized" />);
    expect(alphaInput(dialog)).toHaveFocus();
    expectAlpha(dialog, '0.50');
    expect(new FormData(form).get('tint')).toBe('#3366997f');
    rerender(<Theme {...props} />);
    expect(alphaInput(dialog)).toHaveValue('50%');
    expect(alphaInput(dialog)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-COLOR-FIELD-3.5 edits individual alpha bytes through the slider and numeric input', async () => {
    const user = userEvent.setup();
    render(<Theme defaultValue="#33669900" alphaScale="byte" allowsTransparency />);
    const form = themeForm();
    const dialog = await openPicker(user);
    const slider = alphaSlider(dialog);
    expectAlpha(dialog, '0');
    slider.focus();
    await user.keyboard('{ArrowRight}');
    expectAlpha(dialog, '1');
    expect(new FormData(form).get('tint')).toBe('#33669901');

    await user.clear(alphaInput(dialog));
    await user.type(alphaInput(dialog), '128{Enter}');
    expectAlpha(dialog, '128');
    expect(new FormData(form).get('tint')).toBe('#33669980');
    slider.focus();
    await user.keyboard('{End}');
    expectAlpha(dialog, '255');
    expect(new FormData(form).get('tint')).toBe('#336699ff');
    await user.keyboard('{Home}');
    expectAlpha(dialog, '0');
    expect(new FormData(form).get('tint')).toBe('#33669900');
  });

  it('UIC-COLOR-FIELD-3.5 yields zoom and horizontal wheel gestures over a focused alpha input', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Theme defaultValue="#33669980" alphaScale="byte" />);
    const dialog = await openPicker(user);
    const input = alphaInput(dialog);
    await user.click(input);
    expect(fireEvent.wheel(input, { deltaY: -100, metaKey: true })).toBe(true);
    expect(fireEvent.wheel(input, { deltaY: -100, ctrlKey: true })).toBe(true);
    expect(fireEvent.wheel(input, { deltaX: 100, deltaY: 10 })).toBe(true);
    expectAlpha(dialog, '128');
    expect(fireEvent.wheel(input, { deltaY: -100 })).toBe(false);
    expectAlpha(dialog, '129');
    rerender(<Theme defaultValue="#33669980" alphaScale="normalized" />);
    expect(fireEvent.wheel(alphaInput(dialog), { deltaY: -100 })).toBe(false);
    expectAlpha(dialog, '0.52');
  });

  it('UIC-COLOR-FIELD-3.5 reads two decimal places and steps a normalized slider by one hundredth', async () => {
    const user = userEvent.setup();
    render(
      <Theme
        defaultValue="rgba(51, 102, 153, 0)"
        valueFormat="rgb"
        alphaScale="normalized"
        allowsTransparency
      />,
    );
    const form = themeForm();
    const dialog = await openPicker(user);
    expectAlpha(dialog, '0.00');
    await user.clear(alphaInput(dialog));
    await user.type(alphaInput(dialog), '0.50{Enter}');
    expectAlpha(dialog, '0.50');
    expect(new FormData(form).get('tint')).toBe('rgba(51, 102, 153, 0.5)');

    alphaSlider(dialog).focus();
    await user.keyboard('{End}');
    expectAlpha(dialog, '1.00');
    expect(new FormData(form).get('tint')).toBe('rgba(51, 102, 153, 1)');
    await user.keyboard('{Home}{ArrowRight}');
    expectAlpha(dialog, '0.01');
    expect(new FormData(form).get('tint')).toBe('rgba(51, 102, 153, 0.01)');
  });

  it('UIC-COLOR-FIELD-3.5 keeps byte-precise typed CSS in the form and shows alpha beside the input', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <Theme
        defaultValue="#336699"
        alphaScale="byte"
        allowsTyping
        valueFormat="rgb"
        onCommit={onCommit}
      />,
    );
    const form = themeForm();
    expect(screen.getByText('Alpha: 255/255')).toBeVisible();
    let dialog = await openPicker(user);
    expect(within(dialog).queryByRole('slider', { name: 'Alpha' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    const entry = screen.getByRole('textbox', { name: 'Tint' });
    await user.clear(entry);
    await user.type(entry, '#12345601{Enter}');
    const css = `rgba(18, 52, 86, ${1 / 255})`;
    expect(new FormData(form).get('tint')).toBe(css);
    expect(onCommit).toHaveBeenLastCalledWith(css);
    expect(entry).toHaveValue('#12345601');
    expect(screen.getByText('Alpha: 1/255')).toBeVisible();
    expect(entry).toHaveAccessibleDescription(/Alpha: 1\/255/);

    dialog = await openPicker(user);
    expectAlpha(dialog, '1');
    await user.clear(alphaInput(dialog));
    await user.type(alphaInput(dialog), '128{Enter}');
    expect(new FormData(form).get('tint')).toBe(`rgba(18, 52, 86, ${128 / 255})`);
    await user.keyboard('{Escape}');
    expect(entry).toHaveValue('#12345680');
    expect(screen.getByText('Alpha: 128/255')).toBeVisible();
  });

  it('UIC-COLOR-FIELD-3.5 shows scaled alpha on a read-only trigger without changing its CSS color', () => {
    const props = { value: '#12345601', allowsTransparency: true, isReadOnly: true };
    const { rerender } = render(<Theme {...props} alphaScale="byte" />);
    const trigger = screen.getByRole('button', { name: /^Tint\b/ });
    expect(within(trigger).getByText('Alpha: 1/255')).toBeVisible();
    expect(within(trigger).getByText('#12345601')).toBeVisible();

    rerender(<Theme {...props} alphaScale="normalized" />);
    expect(within(trigger).getByText('Alpha: 0.00')).toBeVisible();
    expect(new FormData(themeForm()).get('tint')).toBe('#12345601');
    rerender(<Theme {...props} value="#123456ff" alphaScale="normalized" />);
    expect(within(trigger).getByText('Alpha: 1.00')).toBeVisible();
    rerender(<Theme {...props} value="#123456ff" alphaScale="byte" />);
    expect(within(trigger).getByText('Alpha: 255/255')).toBeVisible();
    rerender(<Theme {...props} />);
    expect(trigger).toHaveAccessibleName('Tint #12345601');
    expect(within(trigger).queryByText(/Alpha/)).not.toBeInTheDocument();
  });

  it('UIC-COLOR-FIELD-3.5 copies the exact functional RGB color in both alpha scales', async () => {
    const user = userEvent.setup();
    const props = { value: '#12345601', format: 'rgb' } as const;
    const css = 'rgba(18, 52, 86, 0.00392156862745098)';
    const { rerender } = render(<Theme {...props} allowsTyping alphaScale="byte" />);
    for (const scale of ['byte', 'normalized'] as const) {
      rerender(<Theme {...props} allowsTyping alphaScale={scale} />);
      const input = screen.getByRole('textbox', { name: 'Tint' });
      expect(input).toHaveValue(css);
      await user.click(input);
      await user.keyboard('{Control>}a{/Control}');
      expect((await user.copy())?.getData('text/plain')).toBe(css);
    }

    for (const scale of ['byte', 'normalized'] as const) {
      rerender(<Theme {...props} isReadOnly alphaScale={scale} />);
      const trigger = screen.getByRole('button', { name: /^Tint\b/ });
      expect(trigger.querySelector('.ui-color-field__value')?.textContent).toBe(css);
      expect(trigger).toHaveAccessibleName(
        `Tint ${css} Alpha: ${scale === 'byte' ? '1/255' : '0.00'}`,
      );
    }
  });

  it('UIC-COLOR-FIELD-3.5 localizes numeric alpha entry and readouts while submitting CSS decimals', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="de-DE">
        <Theme
          defaultValue="rgba(51, 102, 153, 0.5)"
          alphaScale="normalized"
          valueFormat="rgb"
          allowsTransparency
        />
      </UiProvider>,
    );
    const form = themeForm();
    expect(screen.getByText('Alpha: 0,50')).toBeVisible();
    const dialog = await openPicker(user);
    expectAlpha(dialog, '0,50');
    await user.clear(alphaInput(dialog));
    await user.type(alphaInput(dialog), '0,25{Enter}');
    expectAlpha(dialog, '0,25');
    expect(new FormData(form).get('tint')).toBe('rgba(51, 102, 153, 0.25)');
    await user.keyboard('{Escape}');
    expect(screen.getByText('Alpha: 0,25')).toBeVisible();
  });
});
