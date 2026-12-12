import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { chooseFieldMenuItem } from '../../../test/field-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FieldMenus } from '../field/menus/index.js';
import { ColorField } from './color-field.js';

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-field');
}

function trigger() {
  return htmlElement(document.querySelector<HTMLElement>('.ui-color-field__trigger'));
}

const form = () => elementOf(screen.getByRole('form', { name: 'Theme' }), 'HTMLFormElement');

describe('ColorField', () => {
  it('UIC-COLOR-FIELD-1.1 is a field that starts with no color', () => {
    const { container } = render(<ColorField label="Accent" />);
    expect(root(container)).toHaveClass('ui-field', 'ui-color-field');
    expect(trigger()).toHaveAccessibleName('Accent No color');
    expect(container.querySelector('.ui-color-swatch')).toHaveAttribute('data-empty', 'true');
    expectHooksMatchSpec(container, 'COLOR-FIELD', { slots: ['trigger', 'swatch', 'value'] });
    expectHooksMatchSpec(container, 'FIELD', { slots: ['label', 'control'] });
  });

  it('UIC-COLOR-FIELD-1.2 shows a swatch and the color text in each format', () => {
    const { container, rerender } = render(
      <ColorField id="accent" label="Accent" defaultValue="#aabbcc" description="Brand color." />,
    );
    const value = () => container.querySelector('.ui-color-field__value');
    expect(value()).toHaveTextContent('#AABBCC');
    expect(value()).not.toHaveAttribute('data-placeholder');
    expect(trigger()).toHaveAccessibleName('Accent #AABBCC');
    expect(trigger()).toHaveAttribute('id', 'accent-control');
    expect(trigger()).toHaveAccessibleDescription('Brand color.');
    expect(container.querySelector('.ui-color-field__swatch')).toHaveClass('ui-color-swatch');
    rerender(<ColorField id="accent" label="Accent" value="#336699" format="rgb" />);
    expect(value()).toHaveTextContent('rgb(51, 102, 153)');
    rerender(<ColorField id="accent" label="Accent" value="#336699" format="hsl" />);
    expect(value()).toHaveTextContent('hsl(210, 50%, 40%)');
    rerender(<ColorField id="accent" label="Accent" value="#336699" format="hsb" />);
    expect(value()).toHaveTextContent('hsb(210, 66.67%, 60%)');
    rerender(<ColorField id="accent" label="Accent" value={null} placeholder="Pick a color" />);
    expect(value()).toHaveTextContent('Pick a color');
    expect(value()).toHaveAttribute('data-placeholder', 'true');
    rerender(<ColorField id="accent" label="Accent" value="#336699" isDisabled />);
    expect(trigger()).toBeDisabled();
  });

  it('UIC-COLOR-FIELD-1.2 keeps a read-only trigger focusable and never opens the picker', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<ColorField label="Accent" value="#336699" isReadOnly onCommit={onCommit} />);
    expect(trigger()).toBeEnabled();
    await user.tab();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAccessibleName('Accent #336699');
    await user.keyboard('{Enter}');
    await user.click(trigger());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.keyboard('{Backspace}');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('UIC-COLOR-FIELD-1.3 closes the picker when the field locks and keeps it closed when unlocked', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ColorField label="Accent" defaultValue="#336699" />);
    await user.click(trigger());
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    rerender(<ColorField label="Accent" defaultValue="#336699" isReadOnly />);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    rerender(<ColorField label="Accent" defaultValue="#336699" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('UIC-COLOR-FIELD-1.3 opens a picker with an area, a hue slider, a hex input and Clear', async () => {
    const user = userEvent.setup();
    render(<ColorField label="Accent" defaultValue="#336699" />);
    await user.click(trigger());
    const dialog = await screen.findByRole('dialog', { name: 'Accent' });
    expect(dialog).toHaveClass('ui-color-field__dialog');
    const popover = dialog.closest<HTMLElement>('.ui-color-field__popover');
    expect(popover).toHaveAttribute('data-layer', 'dropdown');
    expect(popover?.style.zIndex).toBe('130');
    expect(within(dialog).getByRole('slider', { name: 'Hue' })).toBeInTheDocument();
    expect(within(dialog).getAllByRole('slider').length).toBeGreaterThanOrEqual(2);
    expect(within(dialog).getByRole('textbox', { name: 'Hex color' })).toHaveValue('#336699');
    expect(within(dialog).getByRole('button', { name: 'Clear' })).toBeEnabled();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expectHooksMatchSpec(document.body, 'COLOR-FIELD', {
      slots: [
        'trigger',
        'swatch',
        'value',
        'popover',
        'dialog',
        'area',
        'slider',
        'track',
        'thumb',
        'channels',
        'hex',
        'input',
        'clear',
      ],
    });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('UIC-COLOR-FIELD-1.3 has no Clear button when required', async () => {
    const user = userEvent.setup();
    render(<ColorField label="Accent" defaultValue="#336699" isRequired />);
    await user.click(trigger());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  });

  it('UIC-COLOR-FIELD-1.4 forwards the class name, data attributes and id to its root', () => {
    const { container } = render(
      <ColorField id="accent" label="Accent" className="compact" data-test="accent" />,
    );
    expect(root(container)).toHaveClass('ui-color-field', 'compact');
    expect(root(container)).toHaveAttribute('id', 'accent');
    expect(root(container)).toHaveAttribute('data-test', 'accent');
    expectHooksMatchSpec(container, 'COLOR-FIELD', { callerAttributes: ['data-test'] });
  });

  it('UIC-COLOR-FIELD-2.1 sets lowercase hex while picking and commits when the picker closes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <ColorField label="Accent" defaultValue="#336699" onChange={onChange} onCommit={onCommit} />,
    );
    await user.click(trigger());
    const dialog = await screen.findByRole('dialog');
    const hue = within(dialog).getByRole('slider', { name: 'Hue' });
    hue.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.lastCall?.[0]).toMatch(/^#[0-9a-f]{6}$/);
    expect(onCommit).not.toHaveBeenCalled();
    const hex = within(dialog).getByRole('textbox', { name: 'Hex color' });
    await user.clear(hex);
    await user.type(hex, 'FF0000{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('#ff0000');
    await user.keyboard('{Escape}');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('#ff0000');
    expect(trigger()).toHaveAccessibleName('Accent #FF0000');
  });

  it('UIC-COLOR-FIELD-2.2 clears an optional color from the picker or the keyboard', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { unmount } = render(
      <ColorField label="Accent" defaultValue="#336699" onCommit={onCommit} />,
    );
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(onCommit).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(trigger()).toHaveAccessibleName('Accent No color');
    await user.click(trigger());
    expect(await screen.findByRole('button', { name: 'Clear' })).toBeDisabled();
    await user.keyboard('{Escape}');
    unmount();

    render(<ColorField label="Accent" defaultValue="#336699" onCommit={onCommit} />);
    trigger().focus();
    await user.keyboard('{Backspace}');
    expect(onCommit).toHaveBeenLastCalledWith(null);
    await user.keyboard('{Control>}z{/Control}');
    expect(trigger()).toHaveAccessibleName('Accent #336699');
  });

  it('UIC-COLOR-FIELD-2.2 ignores clearing keys when required', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<ColorField label="Accent" defaultValue="#336699" isRequired onCommit={onCommit} />);
    trigger().focus();
    await user.keyboard('{Delete}');
    expect(onCommit).not.toHaveBeenCalled();
    expect(trigger()).toHaveAccessibleName('Accent #336699');
  });

  it('UIC-COLOR-FIELD-2.4 submits the stored value under its name', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <form aria-label="Theme">
        <ColorField label="Accent" name="accent" defaultValue="#336699" format="rgb" />
      </form>,
    );
    expect(new FormData(form()).getAll('accent')).toEqual(['#336699']);
    trigger().focus();
    await user.keyboard('{Backspace}');
    expect(new FormData(form()).getAll('accent')).toEqual(['']);
    unmount();
    const { rerender } = render(
      <form aria-label="Theme">
        <ColorField label="Accent" name="accent" defaultValue="#336699" allowsTyping />
      </form>,
    );
    expect(screen.getByRole('textbox', { name: 'Accent' })).not.toHaveAttribute('name');
    expect(new FormData(form()).getAll('accent')).toEqual(['#336699']);
    rerender(
      <form aria-label="Theme">
        <ColorField label="Accent" name="accent" defaultValue="#336699" allowsTyping isDisabled />
      </form>,
    );
    expect(new FormData(form()).getAll('accent')).toEqual([]);
  });

  it('UIC-COLOR-FIELD-2.3 shows dirty state, restores and sets the default from the menu', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FieldMenus menu={['clear', 'set-default']}>
        <ColorField
          showRestoreButton
          label="Accent"
          committedValue="#336699"
          defaultValue="#000000"
        />
      </FieldMenus>,
    );
    await chooseFieldMenuItem(user, trigger(), 'Set to default');
    expect(trigger()).toHaveAccessibleName('Accent #000000');
    expect(root(container)).toHaveAttribute('data-dirty', 'true');
    await user.click(screen.getByRole('button', { name: 'Restore Accent' }));
    expect(trigger()).toHaveAccessibleName('Accent #336699');
    await user.keyboard('{Control>}z{/Control}');
    expect(trigger()).toHaveAccessibleName('Accent #000000');
    await user.keyboard('{Control>}y{/Control}');
    expect(trigger()).toHaveAccessibleName('Accent #336699');
  });

  it('UIC-COLOR-FIELD-2.3 shows validation statuses', () => {
    const { container, rerender } = render(<ColorField label="Accent" isRequired />);
    expect(root(container)).toHaveAttribute('data-validation', 'invalid');
    rerender(
      <ColorField
        label="Accent"
        value="#ffff00"
        validate={() => ({ severity: 'warning', message: 'Low contrast.' })}
      />,
    );
    expect(root(container)).toHaveAttribute('data-validation', 'warning');
    expect(trigger()).toHaveAccessibleDescription('Low contrast.');
    rerender(<ColorField label="Accent" value="#ffff00" isPending />);
    expect(root(container)).toHaveAttribute('data-validation', 'pending');
  });

  it('UIC-COLOR-FIELD-2.4 reports a value that is no color as invalid', () => {
    const { container, rerender } = render(
      <ColorField label="Accent" value="not-a-color" isRequired />,
    );
    const field = container.querySelector('.ui-field');
    expect(field).toHaveAttribute('data-validation', 'invalid');
    expect(screen.getByText('Enter a color, such as #3366ff.')).toBeInTheDocument();
    rerender(<ColorField label="Accent" value="336699" isRequired />);
    expect(field).toHaveAttribute('data-validation', 'valid');
    rerender(<ColorField label="Accent" value={null} />);
    expect(field).toHaveAttribute('data-validation', 'valid');
  });

  it('UIC-COLOR-FIELD-1.2 gives the trigger the field control props', () => {
    const { rerender } = render(
      <ColorField id="accent" label="Accent" description="Brand color." defaultValue="#336699" />,
    );
    const trigger = screen.getByRole('button', { name: 'Accent #336699' });
    expect(trigger).toHaveAttribute('id', 'accent-control');
    expect(trigger).toHaveAccessibleDescription('Brand color.');
    rerender(<ColorField id="accent" label="Accent" defaultValue="#336699" isDisabled />);
    expect(screen.getByRole('button', { name: 'Accent #336699' })).toBeDisabled();
  });

  it('UIC-COLOR-FIELD-1.6 takes its open state from the owner, and stays closed while locked', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <ColorField label="Accent" defaultValue="#336699" isOpen onOpenChange={onOpenChange} />,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    rerender(
      <ColorField
        label="Accent"
        defaultValue="#336699"
        isOpen
        isDisabled
        onOpenChange={onOpenChange}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('UIC-COLOR-FIELD-1.6 starts open on request and commits as it closes', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<ColorField label="Accent" defaultOpen onOpenChange={onOpenChange} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
