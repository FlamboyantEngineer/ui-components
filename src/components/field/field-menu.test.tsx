import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TextField } from '../../../test/field-fixtures.js';
import { readMenuIcons } from '../../../test/menu-fixtures.js';
import { PlusGlyph, StarGlyph } from '../../core/glyphs.js';
import { useOfferRestoreEntry } from './field-restore-entries.js';
import type { FieldState } from './field-state.js';
import { type FieldMenuEntry, FieldMenus } from './menus/index.js';

const menu: FieldMenuEntry[] = [
  { id: 'copy', label: 'Copy name', icon: PlusGlyph },
  'clear',
  'reset',
  'set-default',
  'help',
];

/** Opens the field menu from its control with Shift+F10, as a keyboard reader does. */
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('textbox'));
  await user.keyboard('{Shift>}{F10}{/Shift}');
  return screen.findByRole('menu', { name: 'Fruit actions' });
}

const names = (menuElement: HTMLElement) =>
  within(menuElement)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);

/** The help tooltip, shown visually only: the help already describes its button or control. */
const helpTooltip = () => document.querySelector<HTMLElement>('.ui-field__help-tooltip');
const findHelpTooltip = () =>
  waitFor(() => {
    const tooltip = helpTooltip();
    if (!tooltip) throw new Error('no help tooltip');
    return tooltip;
  });

function RestorePear({ onRestore }: { onRestore: () => void }) {
  useOfferRestoreEntry('pear', { label: 'Pear', isDisabled: false, onRestore });
  return null;
}

describe('Field menu', () => {
  it('UIC-FIELD-6.1 UIC-FIELD-1.4 keeps browser editing and shows buttonless help without FieldMenus', async () => {
    const user = userEvent.setup();
    render(<TextField help="Pick a fruit" showHelpButton={false} />);
    const input = screen.getByRole('textbox');
    expect(screen.getByText('Pick a fruit')).toBeVisible();
    expect(input).toHaveAccessibleDescription('Pick a fruit');
    expect(fireEvent.contextMenu(input)).toBe(true);
    await user.click(input);
    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('UIC-FIELD-6.1 scopes menu settings to the nearest provider', async () => {
    const user = userEvent.setup();
    render(
      <FieldMenus menu={['reset']}>
        <TextField options={{ emptyValue: '' }} />
        <FieldMenus menu={['clear']}>
          <TextField label="Variety" options={{ defaultValue: 'Fuji', emptyValue: '' }} />
        </FieldMenus>
      </FieldMenus>,
    );
    fireEvent.contextMenu(screen.getByRole('textbox', { name: 'Variety' }));
    expect(names(await screen.findByRole('menu', { name: 'Variety actions' }))).toEqual(['Clear']);
    await user.keyboard('{Escape}');
    fireEvent.contextMenu(screen.getByRole('textbox', { name: 'Fruit' }));
    expect(names(await screen.findByRole('menu', { name: 'Fruit actions' }))).toEqual(['Reset']);
  });

  it('UIC-FIELD-6.1 lists built-in and custom entries in the caller order', async () => {
    const user = userEvent.setup();
    render(
      <FieldMenus menu={menu}>
        <TextField options={{ committedValue: 'Fig', defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    const opened = await openMenu(user);
    expect(names(opened)).toEqual(['Copy name', 'Clear', 'Reset', 'Set to default', 'Help']);
    const glyphs = within(opened)
      .getAllByRole('menuitem')
      .map((item) => item.querySelector('[data-glyph]')?.getAttribute('data-glyph'));
    expect(glyphs).toEqual(['plus', 'close', 'restore', 'refresh', 'help']);
  });

  it('UIC-FIELD-6.1 offers Clear and Reset by default, and no menu button', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <FieldMenus>
        <TextField options={{ emptyValue: '' }} />
      </FieldMenus>,
    );
    expect(screen.queryByRole('button', { name: 'Fruit actions' })).not.toBeInTheDocument();
    expect(container.querySelector('.ui-dropdown-menu')).toBeNull();
    expect(names(await openMenu(user))).toEqual(['Clear', 'Reset']);
    await user.keyboard('{Escape}');
    // A field that can never be cleared leaves Clear out.
    rerender(
      <FieldMenus>
        <TextField options={{ emptyValue: '', isRequired: true }} />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['Reset']);
    await user.keyboard('{Escape}');
    rerender(
      <FieldMenus>
        <TextField />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['Reset']);
  });

  it('UIC-FIELD-6.2 disables Clear, Reset and Set to default when they have nothing to do', async () => {
    const user = userEvent.setup();
    render(
      <FieldMenus menu={['clear', 'reset', 'set-default', 'help']}>
        <TextField options={{ committedValue: 'Apple', defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    let opened = await openMenu(user);
    const disabled = (name: string) =>
      within(opened).getByRole('menuitem', { name }).getAttribute('aria-disabled');
    expect(disabled('Clear')).toBeNull();
    expect(disabled('Reset')).toBe('true');
    expect(disabled('Set to default')).toBe('true');
    expect(disabled('Help')).toBeNull();
    await user.keyboard('{Escape}');
    await user.clear(screen.getByRole('textbox'));
    opened = await openMenu(user);
    expect(disabled('Clear')).toBe('true');
    expect(disabled('Reset')).toBeNull();
  });

  it('UIC-FIELD-6.2 draws no menu for an empty list and keeps the browser menu', () => {
    const { container } = render(
      <FieldMenus menu={[]}>
        <TextField description="Seasonal" />
      </FieldMenus>,
    );
    expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true);
    expect(fireEvent.contextMenu(screen.getByText('Seasonal'))).toBe(true);
    // The field renders its root alone: no menu machinery beside it.
    expect(container.children).toHaveLength(1);
  });

  it('UIC-FIELD-1.7 keeps a read-only menu with value actions disabled and refuses a disabled one', async () => {
    const user = userEvent.setup();
    const options = { value: 'Fig', committedValue: 'Pear', defaultValue: 'Apple', emptyValue: '' };
    const { rerender } = render(
      <FieldMenus menu={menu}>
        <TextField options={{ ...options, isReadOnly: true }} />
      </FieldMenus>,
    );
    const opened = await openMenu(user);
    for (const name of ['Clear', 'Reset', 'Set to default']) {
      expect(within(opened).getByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    expect(within(opened).getByRole('menuitem', { name: 'Help' })).not.toHaveAttribute(
      'aria-disabled',
    );
    await user.keyboard('{Escape}');
    rerender(
      <FieldMenus menu={menu}>
        <TextField options={{ ...options, isDisabled: true }} />
      </FieldMenus>,
    );
    expect(fireEvent.contextMenu(screen.getByText('Fruit'))).toBe(true);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-FIELD-6.3 respects a part that handles its own context menu', () => {
    const onContextMenu = vi.fn();
    render(
      <FieldMenus>
        <TextField
          description={
            <button
              type="button"
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu();
              }}
            >
              Show history
            </button>
          }
        />
      </FieldMenus>,
    );
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Show history' }));
    expect(onContextMenu).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).not.toHaveFocus();
  });

  it('UIC-FIELD-6.3 opens as the context menu of the whole field and from the keyboard', async () => {
    const user = userEvent.setup();
    render(
      <FieldMenus menu={menu}>
        <TextField options={{ defaultValue: 'Fig' }} description="Seasonal" />
      </FieldMenus>,
    );
    expect(fireEvent.contextMenu(screen.getByText('Seasonal'), { clientX: 20, clientY: 30 })).toBe(
      false,
    );
    expect(screen.getByRole('menu', { name: 'Fruit actions' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(await screen.findByRole('menuitem', { name: 'Copy name' })).toHaveFocus();
  });

  it('UIC-FIELD-6.3 opens on the text of its control, keeping the caret and the draft', async () => {
    const user = userEvent.setup();
    const onState = vi.fn<(state: FieldState<string>) => void>();
    render(
      <FieldMenus menu={menu}>
        <TextField
          options={{ committedValue: 'Fig', defaultValue: 'Fig', emptyValue: '' }}
          onState={onState}
        />
      </FieldMenus>,
    );
    const input = screen.getByRole<HTMLInputElement>('textbox');
    await user.click(input);
    await user.keyboard('{End}s');
    input.setSelectionRange(1, 2);
    // A secondary click on the input's text opens the field menu, not the browser's.
    expect(fireEvent.contextMenu(input)).toBe(false);
    const opened = await screen.findByRole('menu', { name: 'Fruit actions' });
    expect(onState.mock.lastCall?.[0].isDirty).toBe(true);
    await user.keyboard('{Escape}');
    expect(opened).not.toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue('Figs');
    expect([input.selectionStart, input.selectionEnd]).toEqual([1, 2]);
    // The unfinished draft stays uncommitted, so Reset still puts back the saved value.
    fireEvent.contextMenu(input);
    await user.click(await screen.findByRole('menuitem', { name: 'Reset' }));
    expect(input).toHaveValue('Fig');
  });

  it('UIC-FIELD-6.4 runs value commands only for built-ins, even with matching custom keys', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <FieldMenus
        menu={[
          { id: 'clear', label: 'Clear recent searches' },
          {
            id: 'more',
            type: 'section',
            title: 'More',
            items: [
              { id: 'reset', label: 'Reset filters' },
              { id: 'set-default', label: 'Save preset' },
            ],
          },
          'clear',
          'reset',
          'set-default',
        ]}
        onMenuAction={onMenuAction}
      >
        <TextField options={{ committedValue: 'Fig', defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    const choose = async (name: string) =>
      user.click(within(await openMenu(user)).getByRole('menuitem', { name }));
    for (const action of ['Clear recent searches', 'Reset filters', 'Save preset']) {
      await choose(action);
      expect(input).toHaveValue('Figs');
    }
    await choose('Clear');
    expect(input).toHaveValue('');
    await choose('Reset');
    expect(input).toHaveValue('Fig');
    await choose('Set to default');
    expect(input).toHaveValue('Apple');
    expect(onMenuAction.mock.calls.flat()).toEqual([
      'clear',
      'reset',
      'set-default',
      'clear',
      'reset',
      'set-default',
    ]);
  });

  it('UIC-FIELD-6.4 keeps a nested Clear key from running the top-level action', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <FieldMenus
        menu={[
          { id: 'more', label: 'More', items: [{ id: 'clear', label: 'Clear history' }] },
          'clear',
        ]}
        onMenuAction={onMenuAction}
      >
        <TextField options={{ defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    await openMenu(user);
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'Clear history' }));
    expect(screen.getByRole('textbox')).toHaveValue('Apple');
    expect(onMenuAction).toHaveBeenCalledWith('clear');
  });

  it('UIC-FIELD-6.4 UIC-FIELD-6.7 keeps generated restore ids apart from custom actions', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    const onRestore = vi.fn();
    render(
      <FieldMenus
        menu={['reset', { id: 'restore-value:pear', label: 'Restore search' }]}
        onMenuAction={onMenuAction}
      >
        <TextField decoration={<RestorePear onRestore={onRestore} />} />
      </FieldMenus>,
    );
    await user.click(
      within(await openMenu(user)).getByRole('menuitem', { name: 'Restore search' }),
    );
    expect(onMenuAction).toHaveBeenCalledWith('restore-value:pear');
    expect(onRestore).not.toHaveBeenCalled();
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Restore Pear' }));
    expect(onMenuAction).toHaveBeenCalledTimes(1);
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-6.4 applies Clear, Reset and Set to default, keeps focus on the control and reports every entry', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <FieldMenus menu={menu} onMenuAction={onMenuAction}>
        <TextField options={{ committedValue: 'Fig', defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox');
    const choose = async (name: string) =>
      user.click(within(await openMenu(user)).getByRole('menuitem', { name }));
    // Opened from outside the field, the menu returns focus to the control.
    fireEvent.contextMenu(screen.getByText('Fruit'));
    await user.click(await screen.findByRole('menuitem', { name: 'Clear' }));
    expect(input).toHaveValue('');
    await waitFor(() => expect(input).toHaveFocus());
    expect(onMenuAction).toHaveBeenLastCalledWith('clear');
    // Reset puts back the committed value, which differs from the default.
    await choose('Reset');
    expect(input).toHaveValue('Fig');
    await waitFor(() => expect(input).toHaveFocus());
    expect(onMenuAction).toHaveBeenLastCalledWith('reset');
    await choose('Set to default');
    expect(input).toHaveValue('Apple');
    expect(onMenuAction).toHaveBeenLastCalledWith('set-default');
    await choose('Help');
    expect(onMenuAction).toHaveBeenLastCalledWith('help');
    await choose('Copy name');
    expect(onMenuAction).toHaveBeenLastCalledWith('copy');
    expect(input).toHaveValue('Apple');
  });

  it('UIC-FIELD-6.5 offers Help once whenever the field has help, in default and custom menus', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FieldMenus>
        <TextField options={{ emptyValue: '' }} help="Pick a fruit" />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['Clear', 'Reset', 'Help']);
    await user.keyboard('{Escape}');
    rerender(
      <FieldMenus menu={menu}>
        <TextField options={{ emptyValue: '' }} help="Pick a fruit" />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual([
      'Copy name',
      'Clear',
      'Reset',
      'Set to default',
      'Help',
    ]);
    await user.keyboard('{Escape}');
    // A caller's own entry with the id `help` is Help: it is not added again.
    const ownHelp: FieldMenuEntry[] = [{ id: 'help', label: 'About this field' }];
    rerender(
      <FieldMenus menu={ownHelp}>
        <TextField help="Pick a fruit" />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['About this field']);
    await user.keyboard('{Escape}');
    // An empty menu still offers the help.
    rerender(
      <FieldMenus menu={[]}>
        <TextField help="Pick a fruit" />
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['Help']);
    await user.keyboard('{Escape}');
    rerender(
      <FieldMenus menu={[]}>
        <TextField help="" />
      </FieldMenus>,
    );
    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-FIELD-6.5 accepts a nested Help alias and supplies Help when the alias is unavailable', async () => {
    const user = userEvent.setup();
    const about = { id: 'help', label: 'About this field' };
    const field = <TextField help="Pick a fruit" showHelpButton={false} />;
    const { rerender } = render(
      <FieldMenus menu={[{ id: 'more', label: 'More', items: [about] }]}>{field}</FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['More']);
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'About this field' }));
    expect(await findHelpTooltip()).toHaveTextContent('Pick a fruit');
    await user.keyboard('{Escape}');
    rerender(<FieldMenus menu={[{ ...about, isDisabled: true }]}>{field}</FieldMenus>);
    expect(names(await openMenu(user))).toEqual(['About this field', 'Help']);
    await user.keyboard('{Escape}');
    rerender(
      <FieldMenus
        menu={[
          {
            id: 'help',
            type: 'section',
            title: 'Suggestions',
            items: [{ id: 'recent', label: 'Recent' }],
          },
        ]}
      >
        {field}
      </FieldMenus>,
    );
    expect(names(await openMenu(user))).toEqual(['Recent', 'Help']);
  });

  it('UIC-FIELD-6.5 shows the help in a tooltip from Help by keyboard, until Escape', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <FieldMenus onMenuAction={onMenuAction}>
        <TextField help="Pick a fruit" />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox');
    await openMenu(user);
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Help' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    // The focus coming back from the menu keeps it.
    expect(await findHelpTooltip()).toHaveTextContent('Pick a fruit');
    expect(onMenuAction).toHaveBeenLastCalledWith('help');
    await user.type(input, 'F');
    expect(helpTooltip()).not.toBeInTheDocument();
    await openMenu(user);
    await user.keyboard('{ArrowUp}{Enter}');
    await waitFor(() => expect(input).toHaveFocus());
    await findHelpTooltip();
    // eslint-disable-next-line testing-library/prefer-user-event -- the Escape an input method sends while it composes.
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(helpTooltip()).toBeInTheDocument();
    // Escape hides it and goes no further: the typed value stays.
    await user.keyboard('{Escape}');
    expect(helpTooltip()).not.toBeInTheDocument();
    expect(input).toHaveValue('F');
  });

  it('UIC-FIELD-6.5 shows the help from a pointer, against the control without a help button', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <FieldMenus>
        <TextField help="Pick a fruit" showHelpButton={false} />
        <button type="button">Elsewhere</button>
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox');
    expect(screen.queryByRole('button', { name: /help/i })).not.toBeInTheDocument();
    // The help describes the control instead of a button.
    expect(input).toHaveAccessibleDescription('Pick a fruit');
    fireEvent.contextMenu(input);
    await user.click(await screen.findByRole('menuitem', { name: 'Help' }));
    const tooltip = await findHelpTooltip();
    expect(tooltip).toHaveTextContent('Pick a fruit');
    // New help shows in the open tooltip; help going away closes it and leaves the menu.
    rerender(
      <FieldMenus>
        <TextField help="Pick a ripe fruit" showHelpButton={false} />
        <button type="button">Elsewhere</button>
      </FieldMenus>,
    );
    expect(helpTooltip()).toHaveTextContent('Pick a ripe fruit');
    rerender(
      <FieldMenus>
        <TextField showHelpButton={false} />
        <button type="button">Elsewhere</button>
      </FieldMenus>,
    );
    expect(helpTooltip()).not.toBeInTheDocument();
    expect(input).not.toHaveAccessibleDescription();
    // A press anywhere hides it.
    rerender(
      <FieldMenus>
        <TextField help="Pick a fruit" showHelpButton />
        <button type="button">Elsewhere</button>
      </FieldMenus>,
    );
    expect(screen.getByRole('button', { name: 'Help for Fruit' })).toBeInTheDocument();
    fireEvent.contextMenu(input);
    await user.click(await screen.findByRole('menuitem', { name: 'Help' }));
    await findHelpTooltip();
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(helpTooltip()).not.toBeInTheDocument();
    expect(container.querySelector('.ui-field__help-tooltip')).toBeNull();
  });

  it('UIC-FIELD-6.5 offers Help in a read-only field and nothing in a disabled one', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FieldMenus>
        <TextField help="Pick a fruit" options={{ isReadOnly: true }} />
      </FieldMenus>,
    );
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Help' }));
    expect(await findHelpTooltip()).toHaveTextContent('Pick a fruit');
    rerender(
      <FieldMenus>
        <TextField help="Pick a fruit" showHelpButton={false} options={{ isDisabled: true }} />
      </FieldMenus>,
    );
    expect(helpTooltip()).not.toBeInTheDocument();
    expect(screen.getByText('Pick a fruit')).toBeVisible();
    fireEvent.contextMenu(screen.getByRole('textbox'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('Field menu icons', () => {
  it('UIC-FIELD-6.6 replaces and removes built-in icons, keeping their actions', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <FieldMenus
        menu={[{ id: 'copy', label: 'Copy name' }, 'clear', 'reset', 'set-default']}
        menuIcons={{ clear: StarGlyph, reset: null }}
        onMenuAction={onMenuAction}
      >
        <TextField options={{ committedValue: 'Fig', defaultValue: 'Apple', emptyValue: '' }} />
      </FieldMenus>,
    );
    const opened = await openMenu(user);
    expect(readMenuIcons(opened)).toEqual({
      'Copy name': null,
      Clear: 'star',
      Reset: null,
      'Set to default': 'refresh',
    });
    await user.click(within(opened).getByRole('menuitem', { name: 'Clear' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Reset' }));
    expect(screen.getByRole('textbox')).toHaveValue('Fig');
    expect(onMenuAction.mock.calls).toEqual([['clear'], ['reset']]);
  });
});
