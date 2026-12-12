import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubOffscreenCanvas } from '../../../test/canvas.js';
import { elementOf } from '../../../test/elements.js';
import { chooseFieldMenuItem } from '../../../test/field-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FieldMenus } from '../field/menus/index.js';
import { Form } from '../form/form.js';
import { BooleanField, type BooleanFieldVariant } from './boolean-field.js';

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-field');
}

function optionNames() {
  return within(screen.getByRole('listbox'))
    .getAllByRole('option')
    .map((option) => option.textContent);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const form = (variant: BooleanFieldVariant, value: boolean | null) => {
  const { container, unmount } = render(
    <form>
      <BooleanField label="Ripe" name="ripe" variant={variant} value={value} />
    </form>,
  );
  const data = new FormData(elementOf(container.querySelector('form'), 'HTMLFormElement'));
  unmount();
  return data.getAll('ripe');
};

describe('BooleanField', () => {
  it('UIC-BOOLEAN-FIELD-1.1 is a field that starts false and publishes its value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<BooleanField label="Ripe" onChange={onChange} />);
    expect(root(container)).toHaveClass('ui-field', 'ui-boolean-field');
    expect(root(container)).toHaveAttribute('data-value', 'false');
    const checkbox = screen.getByRole('checkbox', { name: 'Ripe' });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).not.toBePartiallyChecked();
    await user.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(root(container)).toHaveAttribute('data-value', 'true');
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD');
    expectHooksMatchSpec(container, 'FIELD', { slots: ['label', 'control'] });
  });

  it('UIC-BOOLEAN-FIELD-1.1 starts a choice unset, where false is a value, and a two-state control false, where required asks for true', async () => {
    const user = userEvent.setup();
    const { container, rerender, unmount } = render(
      <BooleanField label="Agree" variant="segmented" isRequired />,
    );
    expect(root(container)).toHaveAttribute('data-value', 'unset');
    expect(root(container)).toHaveAttribute('data-validation', 'invalid');
    expect(screen.getByText('A value is required.')).toBeInTheDocument();
    rerender(<BooleanField label="Agree" variant="segmented" isRequired value={false} />);
    expect(root(container)).toHaveAttribute('data-validation', 'valid');
    // Left uncontrolled, it keeps the last controlled value (UIC-COMPOSITION-5.1).
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rerender(<BooleanField label="Agree" variant="segmented" isRequired />);
    expect(root(container)).toHaveAttribute('data-value', 'false');
    warn.mockRestore();
    unmount();
    const view = render(<BooleanField label="Agree" allowsUnset isRequired />);
    expect(root(view.container)).toHaveAttribute('data-value', 'unset');
    expect(screen.getByRole('checkbox', { name: 'Agree' })).toBePartiallyChecked();
    view.unmount();

    for (const variant of ['checkbox', 'switch', 'toggle-button'] as const) {
      const view = render(<BooleanField label="Consent" variant={variant} isRequired />);
      expect(root(view.container)).toHaveAttribute('data-value', 'false');
      expect(root(view.container)).toHaveAttribute('data-validation', 'invalid');
      view.rerender(<BooleanField label="Consent" variant={variant} isRequired value />);
      expect(root(view.container)).toHaveAttribute('data-validation', 'valid');
      view.unmount();
    }
    const utils = render(<BooleanField label="Consent" isRequired />);
    const checkbox = screen.getByRole('checkbox', { name: 'Consent' });
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(root(utils.container)).toHaveAttribute('data-validation', 'valid');
    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(root(utils.container)).toHaveAttribute('data-validation', 'invalid');
  });

  it('UIC-BOOLEAN-FIELD-1.4 picks a segment with the arrow keys, as a radio group', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<BooleanField label="Ripe" variant="segmented" defaultValue onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: 'True' }));
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(false);
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it('UIC-BOOLEAN-FIELD-1.2 draws a checkbox, a switch or two segments', () => {
    const { container, rerender } = render(<BooleanField label="Ripe" defaultValue={null} />);
    expect(root(container)).toHaveAttribute('data-variant', 'checkbox');
    expect(screen.getByRole('checkbox', { name: 'Ripe' })).toBePartiallyChecked();
    expect(container.querySelector('.ui-checkbox__label')).toBeNull();
    expectHooksMatchSpec(container, 'CHECKBOX', { slots: ['box', 'glyph'] });

    rerender(<BooleanField label="Ripe" variant="switch" value />);
    const toggle = screen.getByRole('switch', { name: 'Ripe' });
    expect(toggle).toBeChecked();
    expect(root(container)).toHaveAttribute('data-variant', 'switch');
    expect(container.querySelector('.ui-boolean-field__switch')?.tagName).toBe('LABEL');
    // The switch is the library Switch, with its own track, thumb and size.
    expect(container.querySelector('.ui-boolean-field__switch')).toHaveClass('ui-switch');
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD', { slots: ['switch'] });
    expectHooksMatchSpec(container, 'SWITCH', { slots: ['track', 'thumb'] });

    rerender(<BooleanField label="Ripe" variant="segmented" value={false} />);
    const group = screen.getByRole('radiogroup', { name: 'Ripe' });
    expect(group).toHaveClass('ui-segmented-choice');
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      'False',
      'True',
    ]);
    expect(screen.getByRole('radio', { name: 'False' })).toBeChecked();
    rerender(<BooleanField label="Ripe" variant="segmented" value={null} />);
    expect(screen.getByRole('radio', { name: 'False' })).not.toBeChecked();
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD');

    rerender(<BooleanField label="Ripe" variant="segmented" size="sm" value={null} />);
    expect(screen.getByRole('radiogroup', { name: 'Ripe' })).toHaveAttribute('data-size', 'sm');
    rerender(<BooleanField label="Ripe" size="lg" value={null} />);
    expect(container.querySelector('.ui-checkbox')).toHaveAttribute('data-size', 'lg');
  });

  it('UIC-BOOLEAN-FIELD-1.3 captions a switch only with custom labels or while unset', () => {
    const { container, rerender } = render(
      <BooleanField label="Notify" variant="switch" value={false} />,
    );
    const caption = () => container.querySelector('.ui-boolean-field__switch .ui-switch__label');
    expect(caption()).toBeNull();
    rerender(<BooleanField label="Notify" variant="switch" value={null} />);
    expect(caption()).toHaveTextContent('Unset');
    rerender(<BooleanField label="Notify" variant="switch" value={null} unsetLabel="Inherited" />);
    expect(caption()).toHaveTextContent('Inherited');
    rerender(
      <BooleanField
        label="Notify"
        variant="switch"
        value={false}
        trueLabel="Yes"
        falseLabel="No"
      />,
    );
    expect(caption()).toHaveTextContent('No');
    rerender(<BooleanField label="Notify" variant="segmented" value trueLabel="Yes" />);
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'False' })).toBeInTheDocument();
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD');
  });

  it('UIC-BOOLEAN-FIELD-1.4 toggles from the field label and describes the control', async () => {
    const user = userEvent.setup();
    for (const variant of ['checkbox', 'switch'] as const) {
      const onChange = vi.fn();
      const { container, unmount } = render(
        <BooleanField
          id="archived"
          label="Show archived"
          description="Include archived rows."
          variant={variant}
          defaultValue={false}
          onChange={onChange}
        />,
      );
      const label = elementOf(container.querySelector('label.ui-field__label'), 'HTMLLabelElement');
      const input = elementOf(container.querySelector('input'), 'HTMLInputElement');
      expect(label.htmlFor).toBe(input.id);
      expect(input).toHaveAccessibleDescription('Include archived rows.');
      await user.click(screen.getByText('Show archived'));
      expect(onChange).toHaveBeenLastCalledWith(true);
      unmount();
    }
    render(<BooleanField label="Agree" isRequired isReadOnly variant="checkbox" />);
    const box = screen.getByRole('checkbox', { name: 'Agree' });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAttribute('aria-readonly', 'true');
    expect(box).toBeRequired();
  });

  it('UIC-BOOLEAN-FIELD-1.5 submits true or false whatever the variant, and nothing while unset or disabled', () => {
    const variants: BooleanFieldVariant[] = [
      'checkbox',
      'switch',
      'segmented',
      'dropdown',
      'toggle-button',
    ];
    for (const variant of variants) {
      expect(form(variant, true)).toEqual(['true']);
      expect(form(variant, false)).toEqual(['false']);
      expect(form(variant, null)).toEqual([]);
    }
    const { container: disabled } = render(
      <form>
        <BooleanField label="Ripe" name="ripe" variant="checkbox" value isDisabled />
      </form>,
    );
    expect(
      new FormData(elementOf(disabled.querySelector('form'), 'HTMLFormElement')).getAll('ripe'),
    ).toEqual([]);
    expect(screen.getByRole('checkbox')).not.toHaveAttribute('name');
    const { container } = render(
      <BooleanField label="Ripe" name="ripe" variant="segmented" value />,
    );
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD', { slots: ['form-value'] });
  });

  it('UIC-BOOLEAN-FIELD-1.6 forwards the class name, data attributes and id to its root', () => {
    const { container } = render(
      <BooleanField id="ripe" label="Ripe" className="inline" data-test="ripe" />,
    );
    expect(root(container)).toHaveClass('ui-boolean-field', 'inline');
    expect(root(container)).toHaveAttribute('data-test', 'ripe');
    expect(screen.getByRole('checkbox')).toHaveAttribute('id', 'ripe-control');
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD', { callerAttributes: ['data-test'] });
  });

  it('UIC-BOOLEAN-FIELD-1.4 UIC-BOOLEAN-FIELD-3.5 describes an unset switch by its caption', () => {
    const { rerender } = render(
      <BooleanField label="Ripe" variant="switch" value={null} description="Picked today" />,
    );
    const toggle = screen.getByRole('switch', { name: 'Ripe' });
    expect(toggle).toHaveAccessibleDescription('Unset Picked today');
    rerender(
      <BooleanField label="Ripe" variant="switch" value={false} description="Picked today" />,
    );
    expect(toggle).toHaveAccessibleDescription('Picked today');
  });

  it('UIC-BOOLEAN-FIELD-2.1 flips and commits on press and Space, and sets a picked segment', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { unmount } = render(
      <BooleanField label="Ripe" variant="switch" defaultValue={false} onCommit={onCommit} />,
    );
    const toggle = screen.getByRole('switch');
    await user.click(toggle);
    expect(onCommit).toHaveBeenLastCalledWith(true);
    await user.keyboard(' ');
    expect(onCommit).toHaveBeenLastCalledWith(false);
    unmount();
    render(<BooleanField label="Ripe" variant="segmented" onCommit={onCommit} />);
    await user.click(screen.getByRole('radio', { name: 'True' }));
    expect(onCommit).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('radio', { name: 'True' }));
    expect(onCommit).toHaveBeenCalledTimes(3);
  });

  it('UIC-BOOLEAN-FIELD-2.2 cycles back to unset with allowsUnset', async () => {
    const user = userEvent.setup();
    const changes: Array<boolean | null> = [];
    const { unmount } = render(
      <BooleanField label="Inherit" allowsUnset onChange={(value) => changes.push(value)} />,
    );
    const box = screen.getByRole('checkbox');
    await user.click(box);
    await user.click(box);
    await user.click(box);
    expect(changes).toEqual([true, false, null]);
    expect(box).toBePartiallyChecked();
    unmount();

    const { unmount: unmountSegmented } = render(
      <BooleanField
        label="Inherit"
        variant="segmented"
        allowsUnset
        defaultValue
        onChange={(value) => changes.push(value)}
      />,
    );
    await user.click(screen.getByRole('radio', { name: 'Unset' }));
    expect(changes.at(-1)).toBe(null);
    unmountSegmented();

    // A two-state field can never be cleared, so its menu leaves Clear out.
    render(
      <FieldMenus>
        <BooleanField label="Plain" defaultValue />
      </FieldMenus>,
    );
    act(() => screen.getByRole('checkbox', { name: 'Plain' }).focus());
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu', { name: 'Plain actions' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Reset']);
  });

  it('UIC-BOOLEAN-FIELD-2.2 unsets from the field menu with allowsUnset', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FieldMenus>
        <BooleanField label="Inherit" variant="switch" allowsUnset defaultValue />
      </FieldMenus>,
    );
    await chooseFieldMenuItem(user, screen.getByRole('switch', { name: 'Inherit' }), 'Clear');
    expect(root(container)).toHaveAttribute('data-value', 'unset');
  });

  it('UIC-BOOLEAN-FIELD-2.3 refuses presses while locked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <BooleanField label="Ripe" variant="switch" value isReadOnly onChange={onChange} />,
    );
    await user.click(screen.getByRole('switch'));
    rerender(
      <BooleanField label="Ripe" variant="segmented" value isDisabled onChange={onChange} />,
    );
    await user.click(screen.getByRole('radio', { name: 'False' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-BOOLEAN-FIELD-2.3 shows dirty state, restores, undoes and redoes from the control', async () => {
    const user = userEvent.setup();
    const outer: boolean[] = [];
    const { container } = render(
      <div onKeyDown={(event) => outer.push(event.defaultPrevented)}>
        <BooleanField showRestoreButton label="Ripe" committedValue={false} defaultValue={false} />
      </div>,
    );
    const box = screen.getByRole('checkbox');
    await user.click(box);
    expect(root(container)).toHaveAttribute('data-dirty', 'true');
    await user.keyboard('{Control>}z{/Control}');
    expect(box).not.toBeChecked();
    expect(outer.at(-1)).toBe(true);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(box).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Restore Ripe' }));
    expect(box).not.toBeChecked();
    expect(root(container)).not.toHaveAttribute('data-dirty');
  });

  it('UIC-BOOLEAN-FIELD-2.3 shows warnings and pending checks', () => {
    const { container, rerender } = render(
      <BooleanField
        label="Ripe"
        value
        validate={(value) => (value ? { severity: 'warning', message: 'Eat it soon.' } : null)}
      />,
    );
    expect(root(container)).toHaveAttribute('data-validation', 'warning');
    rerender(<BooleanField label="Ripe" value isPending />);
    expect(root(container)).toHaveAttribute('data-validation', 'pending');
  });
  it('UIC-BOOLEAN-FIELD-2.3 keeps the field behaviour in the toggle button', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FieldMenus menu={['clear', 'set-default']}>
        <BooleanField
          showRestoreButton
          label="Ripe"
          variant="toggle-button"
          committedValue={false}
          defaultValue={false}
        />
      </FieldMenus>,
    );
    const button = screen.getByRole('button', { name: 'False Ripe' });
    await user.click(button);
    expect(root(container)).toHaveAttribute('data-dirty', 'true');
    await user.keyboard('{Control>}z{/Control}');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Restore Ripe' }));
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(root(container)).not.toHaveAttribute('data-dirty');
    // A two-state field can never be cleared, so its menu leaves Clear out.
    act(() => button.focus());
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu', { name: 'Ripe actions' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Set to default']);
  });

  it('UIC-BOOLEAN-FIELD-2.3 keeps the field behaviour in the dropdown', async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <FieldMenus>
        <BooleanField
          label="Ripe"
          variant="dropdown"
          allowsUnset
          defaultValue
          validate={(value) =>
            value === false ? { severity: 'error', message: 'Not yet.' } : null
          }
        />
      </FieldMenus>,
    );
    await user.click(screen.getByRole('button', { name: 'True Ripe' }));
    await user.click(screen.getByRole('option', { name: 'False' }));
    expect(root(container)).toHaveAttribute('data-validation', 'invalid');
    expect(container.querySelector('.ui-select-field__select')).toHaveAttribute(
      'data-invalid',
      'true',
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'False Ripe' })).toHaveFocus());
    await user.keyboard('{Control>}z{/Control}');
    expect(root(container)).toHaveAttribute('data-value', 'true');
    await chooseFieldMenuItem(user, screen.getByRole('button', { name: 'True Ripe' }), 'Clear');
    expect(root(container)).toHaveAttribute('data-value', 'unset');
    unmount();
    render(<BooleanField label="Ripe" variant="dropdown" value isReadOnly />);
    await user.click(screen.getByRole('button', { name: 'True Ripe' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-BOOLEAN-FIELD-3.1 draws the select field control with the named values', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = render(
      <BooleanField
        label="Ripe"
        variant="dropdown"
        defaultValue
        trueLabel="Yes"
        falseLabel="No"
        onCommit={onCommit}
      />,
    );
    expect(root(container)).toHaveAttribute('data-variant', 'dropdown');
    const trigger = screen.getByRole('button', { name: 'Yes Ripe' });
    expect(trigger).toHaveClass('ui-select-field__trigger');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    await user.click(trigger);
    expect(optionNames()).toEqual(['Yes', 'No']);
    expect(document.querySelector('.ui-select-field__search')).toBeNull();
    expectHooksMatchSpec(document.body, 'BOOLEAN-FIELD', {
      slots: ['ui-select-field__trigger', 'ui-select-field__popover', 'ui-select-field__option'],
    });
    await user.click(screen.getByRole('option', { name: 'No' }));
    expect(onCommit).toHaveBeenLastCalledWith(false);
    expect(root(container)).toHaveAttribute('data-value', 'false');
    await waitFor(() => expect(screen.getByRole('button', { name: 'No Ripe' })).toHaveFocus());
  });

  it('UIC-BOOLEAN-FIELD-3.1 shows the unset name and lists an unset option with allowsUnset', async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <BooleanField label="Ripe" variant="dropdown" isRequired />,
    );
    const value = container.querySelector('.ui-select-field__value');
    expect(value).toHaveAttribute('data-placeholder', 'true');
    expect(value).toHaveTextContent('Unset');
    await user.click(screen.getByRole('button', { name: 'Unset Ripe' }));
    expect(optionNames()).toEqual(['True', 'False']);
    unmount();
    const changes: Array<boolean | null> = [];
    render(
      <BooleanField
        label="Inherit"
        variant="dropdown"
        allowsUnset
        unsetLabel="Inherited"
        defaultValue
        onChange={(next) => changes.push(next)}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'True Inherit' }));
    expect(optionNames()).toEqual(['Inherited', 'True', 'False']);
    await user.click(screen.getByRole('option', { name: 'Inherited' }));
    expect(changes).toEqual([null]);
    expect(screen.getByRole('button', { name: 'Inherited Inherit' })).toBeInTheDocument();
  });

  it('UIC-BOOLEAN-FIELD-3.2 draws a toggle button named by its value and the field', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = render(
      <BooleanField
        label="Ripe"
        variant="toggle-button"
        description="Picked today."
        defaultValue={false}
        trueLabel="Yes"
        falseLabel="No"
        onCommit={onCommit}
      />,
    );
    const button = screen.getByRole('button', { name: 'No Ripe' });
    expect(button).toHaveClass('ui-boolean-field__toggle-button');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAccessibleDescription('Picked today.');
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD', { slots: ['toggle-button', 'caption'] });
    await user.click(button);
    expect(onCommit).toHaveBeenLastCalledWith(true);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAccessibleName('Yes Ripe');
    expect(button.querySelector('.ui-boolean-field__caption')).toHaveTextContent('Yes');
    await user.keyboard(' ');
    expect(onCommit).toHaveBeenLastCalledWith(false);
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(true);
    const { unmount } = render(
      <BooleanField label="Fresh" labelLayout="control-only" variant="toggle-button" />,
    );
    expect(screen.getByRole('button', { name: 'False Fresh' })).toHaveAttribute(
      'aria-label',
      'Fresh',
    );
    unmount();
  });

  it('UIC-BOOLEAN-FIELD-3.2 cycles with allowsUnset, and refuses presses while locked', async () => {
    const user = userEvent.setup();
    const changes: Array<boolean | null> = [];
    const { unmount: unmountCycling } = render(
      <BooleanField
        label="Inherit"
        variant="toggle-button"
        allowsUnset
        onChange={(next) => changes.push(next)}
      />,
    );
    const button = screen.getByRole('button', { name: 'Unset Inherit' });
    await user.click(button);
    await user.click(button);
    await user.click(button);
    expect(changes).toEqual([true, false, null]);
    unmountCycling();
    const onChange = vi.fn();
    const { rerender } = render(
      <BooleanField label="Ripe" variant="toggle-button" value isReadOnly onChange={onChange} />,
    );
    const locked = screen.getByRole('button', { name: 'True Ripe' });
    expect(locked).toBeEnabled();
    await user.click(locked);
    expect(onChange).not.toHaveBeenCalled();
    expect(locked).toHaveAttribute('aria-pressed', 'true');
    rerender(
      <BooleanField label="Ripe" variant="toggle-button" value isDisabled onChange={onChange} />,
    );
    expect(screen.getByRole('button', { name: 'True Ripe' })).toBeDisabled();
  });

  it('UIC-BOOLEAN-FIELD-3.3 publishes the width of the widest name on the caption', async () => {
    const measureText = vi.fn((text: string) => ({ width: text.length * 7 }));
    stubOffscreenCanvas({ measureText, font: '' });
    const { container } = render(
      <BooleanField
        label="Ripe"
        variant="toggle-button"
        trueLabel="Yes"
        falseLabel="No"
        unsetLabel="Not set"
      />,
    );
    const caption = container.querySelector<HTMLElement>('.ui-boolean-field__caption');
    await waitFor(() =>
      expect(caption?.style.getPropertyValue('--ui-boolean-field-caption-width')).toBe('49px'),
    );
    expectHooksMatchSpec(container, 'BOOLEAN-FIELD');
  });

  it('UIC-BOOLEAN-FIELD-3.4 shows the committed value before a dirty toggle button or dropdown', async () => {
    const user = userEvent.setup();
    const { container: toggleContainer, unmount: unmountToggle } = render(
      <BooleanField label="Ripe" variant="toggle-button" committedValue={false} />,
    );
    expect(toggleContainer.querySelector('.ui-boolean-field__previous')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'False Ripe' }));
    const previous = toggleContainer.querySelector('.ui-boolean-field__previous');
    expect(previous).toHaveClass('ui-field-previous-value');
    expect(previous?.querySelector('del')).toHaveTextContent('False');
    expect(screen.getByRole('button', { name: 'True Ripe' })).toBeInTheDocument();
    expectHooksMatchSpec(toggleContainer, 'BOOLEAN-FIELD', { slots: ['previous'] });
    unmountToggle();
    const { container: dropdownContainer } = render(
      <BooleanField label="Ripe" variant="dropdown" committedValue />,
    );
    await user.click(screen.getByRole('button', { name: 'True Ripe' }));
    await user.click(screen.getByRole('option', { name: 'False' }));
    expect(dropdownContainer.querySelector('.ui-select-field__previous del')).toHaveTextContent(
      'True',
    );
    expect(screen.getByRole('button', { name: 'False Ripe' })).toBeInTheDocument();
  });

  it('UIC-BOOLEAN-FIELD-2.3 focuses the segmented choice from autoFocus, the form and restore', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <BooleanField label="Value" variant="segmented" autoFocus defaultValue={true} />,
    );
    await waitFor(() => expect(screen.getByRole('radio', { name: 'True' })).toHaveFocus());
    unmount();

    const { rerender } = render(
      <Form>
        <BooleanField label="Value" variant="segmented" isRequired allowsUnset />
        <button type="submit">Submit</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByRole('radio', { name: 'Unset' })).toHaveFocus();

    rerender(
      <Form>
        <BooleanField label="Value" variant="checkbox" isRequired allowsUnset />
        <button type="submit">Submit</button>
      </Form>,
    );
    rerender(
      <Form>
        <BooleanField label="Value" variant="segmented" isRequired />
        <button type="submit">Submit</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByRole('radio', { name: 'False' })).toHaveFocus();
  });
});
