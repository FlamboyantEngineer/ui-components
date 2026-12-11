import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordIntersections } from '../../../test/observers.js';
import { keysOf } from '../../../test/selection.js';
import { MoreVerticalGlyph, PlusGlyph, SaveGlyph } from '../../core/glyphs.js';
import type { Selection } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { MenuItem, MenuSection } from '../menu/menu.js';
import { DropdownMenu } from './dropdown-menu.js';

const items = [
  { id: 'cut', label: 'Cut' },
  { id: 'copy', label: 'Copy' },
  { id: 'paste', label: 'Paste', isDisabled: true },
];

describe('DropdownMenu', () => {
  it('UIC-DROPDOWN-MENU-1.1 draws a button with a start icon and a caret', () => {
    const { container, rerender } = render(
      <DropdownMenu label="Edit" icon={PlusGlyph} variant="primary" size="sm" items={items} />,
    );
    const trigger = screen.getByRole('button', { name: 'Edit' });
    expect(trigger).toHaveClass('ui-button', 'ui-dropdown-menu');
    expect(trigger).toHaveAttribute('data-variant', 'primary');
    expect(trigger).toHaveAttribute('data-size', 'sm');
    expect(trigger.querySelector('.ui-button__start-icon')).toHaveAttribute('data-glyph', 'plus');
    const caret = trigger.querySelector('.ui-dropdown-menu__caret');
    expect(caret).toHaveAttribute('data-glyph', 'chevron-down');
    expect(caret?.closest('.ui-button__end-icon')).not.toBeNull();
    expectHooksMatchSpec(container, 'DROPDOWN-MENU', { slots: ['caret'] });

    rerender(<DropdownMenu label="Edit" showCaret={false} isDisabled items={items} />);
    expect(trigger.querySelector('.ui-dropdown-menu__caret')).toBeNull();
    expect(trigger).toHaveAttribute('data-variant', 'secondary');
    expect(trigger).toBeDisabled();
  });

  it('UIC-DROPDOWN-MENU-1.2 draws an icon button named by its label', () => {
    const { container, rerender } = render(
      <DropdownMenu label="More actions" iconOnly items={items} />,
    );
    const trigger = screen.getByRole('button', { name: 'More actions' });
    expect(trigger).toHaveClass('ui-button', 'ui-dropdown-menu');
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger.querySelector('.ui-button__icon')).toHaveAttribute('data-glyph', 'more');
    expect(trigger.querySelector('.ui-dropdown-menu__caret')).toBeNull();
    expectHooksMatchSpec(container, 'DROPDOWN-MENU');
    rerender(<DropdownMenu label="Options" iconOnly icon={MoreVerticalGlyph} items={items} />);
    expect(
      screen.getByRole('button', { name: 'Options' }).querySelector('.ui-button__icon'),
    ).toHaveAttribute('data-glyph', 'more-vertical');
  });

  it('UIC-DROPDOWN-MENU-1.3 wires the popup attributes and publishes the open state', async () => {
    const user = userEvent.setup();
    render(<DropdownMenu label="Edit" items={items} />);
    const trigger = screen.getByRole('button', { name: 'Edit' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'true');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('data-open');
    await user.click(trigger);
    const menu = await screen.findByRole('menu', { name: 'Edit' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', menu.id);
    expect(trigger).toHaveAttribute('data-open', 'true');
    expectHooksMatchSpec(document.body, 'DROPDOWN-MENU', { slots: ['caret'] });
    await user.keyboard('{Escape}');
    expect(trigger).not.toHaveAttribute('data-open');
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus());
  });

  it('UIC-DROPDOWN-MENU-1.3 follows a controlled open state and names the menu', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender, unmount } = render(
      <DropdownMenu label="Edit" items={items} isOpen={false} onOpenChange={onOpenChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    rerender(
      <DropdownMenu
        label="Edit"
        items={items}
        isOpen
        onOpenChange={onOpenChange}
        aria-label="Clipboard"
      />,
    );
    expect(await screen.findByRole('menu')).toHaveAccessibleName(
      expect.stringContaining('Clipboard'),
    );
    unmount();
    const { unmount: unmountSort } = render(
      <DropdownMenu label="Sort" items={items} defaultOpen />,
    );
    expect(await screen.findByRole('menu', { name: 'Sort' })).toBeInTheDocument();
    unmountSort();
    render(
      <>
        <h2 id="tools">Tools</h2>
        <DropdownMenu label="Edit" items={items} defaultOpen aria-labelledby="tools" />
      </>,
    );
    expect(await screen.findByRole('menu')).toHaveAccessibleName('Tools');
  });

  it.each([
    ['a menu button', {}],
    ['an icon-only menu button', { iconOnly: true }],
    ['a split button', { onPress: () => {} }],
  ])('UIC-DROPDOWN-MENU-1.3 names the menu of %s that starts disabled', async (_case, extra) => {
    const user = userEvent.setup();
    const { rerender } = render(<DropdownMenu label="More" isDisabled items={items} {...extra} />);
    rerender(<DropdownMenu label="More" items={items} {...extra} />);
    const name = 'onPress' in extra ? 'More options' : 'More';
    await user.click(screen.getByRole('button', { name }));
    expect(await screen.findByRole('menu')).toHaveAccessibleName(name);
  });

  it('UIC-DROPDOWN-MENU-1.3 focuses the item autoFocus names on a menu opened by the caller', async () => {
    const { rerender } = render(
      <DropdownMenu label="Edit" items={items} isOpen={false} autoFocus="first" />,
    );
    rerender(<DropdownMenu label="Edit" items={items} isOpen autoFocus="first" />);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveFocus());
    rerender(<DropdownMenu label="Edit" items={items} isOpen={false} />);
    rerender(<DropdownMenu label="Edit" items={items} isOpen />);
    await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
  });

  it('UIC-DROPDOWN-MENU-1.4 passes menu props, children and the derived size to the menu', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn<(key: string | number) => void>();
    const onSelectionChange = vi.fn<(keys: Selection) => void>();
    const { unmount } = render(
      <DropdownMenu
        label="Edit"
        size="xs"
        items={items}
        onAction={onAction}
        placement="bottom end"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByRole('menu')).toHaveAttribute('data-size', 'sm');
    await user.click(screen.getByRole('menuitem', { name: 'Paste' }));
    await user.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(onAction.mock.calls.map((call) => call[0])).toEqual(['copy']);
    unmount();

    render(
      <DropdownMenu
        label="View"
        menuSize="lg"
        selectionMode="single"
        defaultSelectedKeys={['list']}
        onSelectionChange={onSelectionChange}
        disabledKeys={['table']}
      >
        <MenuSection title="Layout">
          <MenuItem id="list">List</MenuItem>
          <MenuItem id="grid">Grid</MenuItem>
          <MenuItem id="table">Table</MenuItem>
        </MenuSection>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByRole('menu')).toHaveAttribute('data-size', 'lg');
    expect(screen.getByRole('menuitemradio', { name: 'List' })).toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: 'Table' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('menuitemradio', { name: 'Grid' }));
    expect(keysOf(requireDefined(onSelectionChange.mock.calls[0])[0])).toEqual(['grid']);
  });

  it('UIC-DROPDOWN-MENU-1.5 returns focus to the trigger after an action or an outside press', async () => {
    const user = userEvent.setup();
    render(<DropdownMenu label="Edit" items={items} />);
    const trigger = screen.getByRole('button', { name: 'Edit' });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Cut' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(trigger);
    await screen.findByRole('menu');
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('UIC-DROPDOWN-MENU-1.6 appends caller classes and forwards id, ref and data attributes', () => {
    const ref = createRef<HTMLButtonElement>();
    const { container } = render(
      <DropdownMenu
        label="Edit"
        items={items}
        className="caller"
        id="edit-menu"
        ref={ref}
        data-probe="menu"
        data-open="always"
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Edit' });
    expect(trigger).toHaveClass('ui-button', 'ui-dropdown-menu', 'caller');
    expect(trigger).toHaveAttribute('id', 'edit-menu');
    expect(trigger).toHaveAttribute('data-probe', 'menu');
    expect(ref.current).toBe(trigger);
    expect(trigger).not.toHaveAttribute('data-open');
    expectHooksMatchSpec(container, 'DROPDOWN-MENU', { callerAttributes: ['data-probe'] });
  });

  it('UIC-DROPDOWN-MENU-1.7 splits the trigger into an action and a chevron that opens the menu', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const onAction = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(
      <DropdownMenu
        label="Save"
        icon={SaveGlyph}
        variant="primary"
        size="sm"
        items={[{ id: 'copy', label: 'Save a copy' }]}
        onPress={onPress}
        onAction={onAction}
        className="caller"
        id="save-action"
        ref={ref}
        data-purpose="save"
      />,
    );
    const group = screen.getByRole('group');
    expect(group).toHaveClass('ui-dropdown-menu', 'caller');
    expect(group).toHaveAttribute('data-split', 'true');
    expect(group).toHaveAttribute('data-purpose', 'save');
    const action = screen.getByRole('button', { name: 'Save' });
    const toggle = screen.getByRole('button', { name: 'More options' });
    expect(action).toHaveClass('ui-button', 'ui-dropdown-menu__action');
    expect(action).toHaveAttribute('id', 'save-action');
    expect(ref.current).toBe(action);
    expect(action).not.toHaveAttribute('aria-haspopup');
    expect(toggle).toHaveClass('ui-button', 'ui-dropdown-menu__toggle');
    for (const button of [action, toggle]) {
      expect(button).toHaveAttribute('data-variant', 'primary');
      expect(button).toHaveAttribute('data-size', 'sm');
    }
    expectHooksMatchSpec(document.body, 'DROPDOWN-MENU', {
      slots: ['action', 'toggle'],
      callerAttributes: ['data-purpose'],
    });

    await user.click(action);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(group).toHaveAttribute('data-open', 'true');
    expect(await screen.findByRole('menu', { name: 'More options' })).toHaveAttribute(
      'data-size',
      'sm',
    );
    await user.click(screen.getByRole('menuitem', { name: 'Save a copy' }));
    expect(onAction.mock.calls[0]?.[0]).toBe('copy');
    expect(group).not.toHaveAttribute('data-open');
    await waitFor(() => expect(toggle).toHaveFocus());
  });

  it('UIC-DROPDOWN-MENU-1.7 disables both halves and follows a controlled open state', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <DropdownMenu label="Save" items={items} onPress={() => {}} isDisabled />,
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More options' })).toBeDisabled();
    rerender(
      <DropdownMenu
        label="Save"
        items={items}
        onPress={() => {}}
        isOpen
        onOpenChange={onOpenChange}
      />,
    );
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  it('UIC-DROPDOWN-MENU-1.4 keeps an uncontrolled selection when the menu closes and opens again', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <DropdownMenu
        label="Fruit"
        selectionMode="multiple"
        defaultSelectedKeys={['apples']}
        onSelectionChange={onSelectionChange}
      >
        <MenuItem id="apples">Apples</MenuItem>
        <MenuItem id="pears">Pears</MenuItem>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'Fruit' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Pears' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Fruit' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Apples' })).toBeChecked();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Pears' })).toBeChecked();
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-DROPDOWN-MENU-1.4 passes filterable to the menu', async () => {
    const user = userEvent.setup();
    render(<DropdownMenu label="Move to" isFilterable items={items} />);
    await user.click(screen.getByRole('button', { name: 'Move to' }));
    await waitFor(() => expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus());
    await user.keyboard('co');
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Copy']);
  });

  it('UIC-DROPDOWN-MENU-1.4 passes the empty notice, match marks and loading props to the menu', async () => {
    const user = userEvent.setup();
    const intersections = recordIntersections();
    const onLoadMore = vi.fn();
    const menu = (isLoadingMore: boolean) => (
      <DropdownMenu
        label="Move to"
        isFilterable
        highlightMatches
        emptyState="No folder matches"
        loadingState={isLoadingMore ? 'loadingMore' : undefined}
        onLoadMore={onLoadMore}
        items={items}
      />
    );
    const { rerender } = render(menu(false));
    await user.click(screen.getByRole('button', { name: 'Move to' }));
    await waitFor(() => expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus());
    act(() => intersections.reportInView(intersections.observed[0]));
    expect(onLoadMore).toHaveBeenCalledOnce();
    rerender(menu(true));
    expect(document.querySelector('.ui-menu__load-more')).toHaveTextContent('Loading');
    await user.keyboard('co');
    expect(document.querySelector('mark')).toHaveTextContent('Co');
    rerender(menu(false));
    await user.keyboard('zz');
    expect(screen.getByText('No folder matches')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('UIC-DROPDOWN-MENU-1.4 keeps the page scrollable and includes submenus in outside dismissal', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <DropdownMenu
        label="Edit"
        onAction={onAction}
        items={[{ id: 'more', label: 'More', items: [{ id: 'copy', label: 'Copy' }] }]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Edit' });
    const overflow = document.documentElement.style.overflow;
    await user.click(trigger);
    await screen.findByRole('menu');
    expect(document.documentElement.style.overflow).toBe(overflow);
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    await user.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(trigger);
    await screen.findByRole('menu');
    await user.keyboard('{ArrowDown}{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'Copy' }));
    expect(onAction).toHaveBeenCalledWith('copy');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-DROPDOWN-MENU-1.9 names the trigger apart from the menu', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <DropdownMenu label="Bold" triggerLabel="Text style" aria-label="Styles" items={items} />,
    );
    // The visible value stays in the name, after what the trigger chooses.
    const trigger = screen.getByRole('button', { name: 'Text style Bold' });
    await user.click(trigger);
    expect(await screen.findByRole('menu', { name: 'Styles' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    rerender(
      <DropdownMenu
        label="Bold"
        triggerLabel="Text style"
        onPress={() => undefined}
        items={items}
      />,
    );
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveClass('ui-dropdown-menu__action');
    expect(screen.getByRole('button', { name: 'Text style' })).toHaveClass(
      'ui-dropdown-menu__toggle',
    );
  });

  it('UIC-DROPDOWN-MENU-1.10 keeps a disabled trigger focusable to show why in its tooltip', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <DropdownMenu
        label="Mode"
        isDisabled
        focusableWhenDisabled
        tooltip="Locked while reviewing"
        onOpenChange={onOpenChange}
        items={items}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Mode' });
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Locked while reviewing');
    await user.keyboard('{Enter}');
    await user.click(trigger);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
