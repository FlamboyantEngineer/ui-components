import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Frame, panelRoot as root, stubFrames } from '../../../test/dock-panel-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { BellGlyph, FolderGlyph, SignOutGlyph } from '../../core/glyphs.js';
import { Menu, MenuItem, MenuSection } from '../menu/menu.js';
import { DockPanelUserMenuContext } from './dock-panel-user-menu.js';
import {
  type AppearanceMode,
  DockPanel,
  DockPanelPane,
  DockPanelUserAppearance,
  DockPanelUserMenu,
  type DockPanelUserMenuProps,
} from './index.js';

beforeEach(() => {
  stubFrames();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The person's menu: two sections, with the appearance row between them. */
function PersonMenu({
  isLocked,
  ...props
}: Partial<DockPanelUserMenuProps> & { isLocked?: boolean }) {
  const [mode, setMode] = useState<AppearanceMode>('system');
  return (
    <DockPanelUserMenu name="Maria Santos" description="Engineer" avatarBadge="--" {...props}>
      <MenuSection id="main" title="Maria Santos">
        <MenuItem id="notifications" icon={BellGlyph}>
          Notifications
        </MenuItem>
      </MenuSection>
      <DockPanelUserAppearance value={mode} onChange={setMode} isDisabled={isLocked} />
      <MenuSection id="account" aria-label="Account">
        <MenuItem id="sign-out" icon={SignOutGlyph}>
          Logout
        </MenuItem>
      </MenuSection>
    </DockPanelUserMenu>
  );
}

function Panel({
  defaultExpanded = true,
  ...menu
}: Partial<DockPanelUserMenuProps> & {
  defaultExpanded?: boolean;
  isLocked?: boolean;
}) {
  return (
    <Frame>
      <DockPanel
        label="Navigation"
        position="start"
        defaultExpanded={defaultExpanded}
        userMenu={<PersonMenu {...menu} />}
      >
        <DockPanelPane id="projects" label="Projects" icon={FolderGlyph}>
          <p>Projects</p>
        </DockPanelPane>
      </DockPanel>
    </Frame>
  );
}

const identity = () =>
  screen.getByRole('button', { name: /^(Maria Santos Engineer|Account menu for Maria Santos)$/ });

const mode = (name: string) => screen.getByRole('menuitemradio', { name });

describe('DockPanelUserMenu', () => {
  it('UIC-DOCK-PANEL-1.7 draws the person at the foot of the expanded panel, after its body', () => {
    const { container } = render(<Panel />);
    const user = root(container).querySelector(':scope > .ui-tabs > .ui-dock-panel__user');
    expect(user).not.toBeNull();
    expect(user?.previousElementSibling).toHaveClass('ui-dock-panel__body');
    expect(user).not.toHaveAttribute('data-compact');
    expect(identity()).toHaveAccessibleName('Maria Santos Engineer');
    expect(container.querySelector('.ui-dock-panel-user-menu__caret')).not.toHaveAttribute(
      'data-open',
    );
    expectHooksMatchSpec(container, 'DOCK-PANEL', {
      slots: ['user', 'button', 'avatar', 'identity', 'name', 'description', 'caret'],
    });
  });

  it('UIC-DOCK-PANEL-1.7 grows the foot upward into the panel, and the caret turns', async () => {
    const onAction = vi.fn();
    const { container } = render(<Panel onAction={onAction} />);
    await userEvent.setup().click(identity());
    const menu = screen.getByRole('menu', { name: 'Account actions' });
    expect(menu).toHaveClass('ui-dock-panel-user-menu__menu');
    expect(menu.closest('.ui-menu-popover')).toHaveClass('ui-dock-panel-user-menu__popover');
    expect(menu.closest('.ui-menu-popover')).toHaveAttribute('data-placement', 'top');
    expect(menu.closest('.ui-menu-popover')).not.toHaveAttribute('data-compact');
    expect(container.querySelector('.ui-dock-panel-user-menu')).toHaveAttribute('data-open');
    expect(container.querySelector('.ui-dock-panel-user-menu__caret')).toHaveAttribute('data-open');
    await userEvent.setup().click(within(menu).getByRole('menuitem', { name: 'Logout' }));
    expect(onAction).toHaveBeenCalledWith('sign-out');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-1.7 draws the avatar alone in the collapsed rail and expands the panel on open', async () => {
    const { container } = render(<Panel defaultExpanded={false} />);
    expect(container.querySelector('.ui-dock-panel__user')).toHaveAttribute('data-compact');
    expect(identity()).not.toHaveTextContent('Engineer');
    expect(container.querySelector('.ui-dock-panel-user-menu__caret')).toBeNull();
    expect(container.querySelector('.ui-avatar__badge')).toBeNull();
    await userEvent.setup().click(identity());
    expect(root(container)).toHaveAttribute('data-expanded');
    expect(container.querySelector('.ui-dock-panel__user')).not.toHaveAttribute('data-compact');
    expect(screen.getByRole('menu', { name: 'Account actions' })).toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-1.7 UIC-DOCK-PANEL-1.8 hand their root elements to a ref', () => {
    const menuRef = createRef<HTMLDivElement>();
    const rowRef = createRef<HTMLElement>();
    render(
      <>
        <PersonMenu ref={menuRef} />
        <Menu aria-label="Modes">
          <DockPanelUserAppearance ref={rowRef} value="light" onChange={() => undefined} />
        </Menu>
      </>,
    );
    expect(menuRef.current).toHaveClass('ui-dock-panel-user-menu');
    expect(rowRef.current).toHaveClass('ui-dock-panel-user-appearance');
  });

  it('UIC-DOCK-PANEL-1.7 keeps the menu its own width over a rail that stays compact', async () => {
    render(
      <DockPanelUserMenuContext value={{ isCompact: true, panel: null, onExpand: undefined }}>
        <PersonMenu />
      </DockPanelUserMenuContext>,
    );
    await userEvent.setup().click(identity());
    const popover = document.querySelector<HTMLElement>('.ui-dock-panel-user-menu__popover');
    expect(popover?.style.getPropertyValue('--ui-trigger-width')).toBe('');
    expect(popover).toHaveAttribute('data-compact');
    expect(screen.getByRole('menu', { name: 'Account actions' })).toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-1.7 takes a controlled open state and its own names', async () => {
    const onOpenChange = vi.fn();
    render(
      <Panel isOpen={false} onOpenChange={onOpenChange} label="Your account" menuLabel="Yours" />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Your account' }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('menu', { name: 'Yours' })).not.toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-1.8 picks an appearance from a row of three menu items and stays open', async () => {
    render(<Panel />);
    const user = userEvent.setup();
    await user.click(identity());
    const modes = screen.getByRole('group', { name: 'Theme' });
    const items = within(modes).getAllByRole('menuitemradio');
    expect(items.map((item) => item.dataset.mode)).toEqual(['light', 'dark', 'system']);
    expect(within(modes).getByRole('menuitemradio', { checked: true })).toHaveAccessibleName(
      'System appearance',
    );
    const dark = within(modes).getByRole('menuitemradio', { name: 'Dark appearance' });
    await user.click(dark);
    expect(dark).toBeChecked();
    expect(screen.getByText('Theme')).toHaveClass('ui-dock-panel-user-appearance__label');
    expect(await screen.findByText('Dark')).toHaveClass('ui-tooltip__content');
    expectHooksMatchSpec(document.body, 'DOCK-PANEL', {
      slots: ['popover', 'menu', 'label', 'mode'],
    });
  });

  it('UIC-DOCK-PANEL-1.8 reaches and chooses every mode with the arrow keys', async () => {
    render(<Panel />);
    const user = userEvent.setup();
    act(() => identity().focus());
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Notifications' })).toHaveFocus(),
    );
    await user.keyboard('{ArrowDown}');
    expect(mode('Light appearance')).toHaveFocus();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(mode('Dark appearance')).toHaveFocus();
    expect(mode('Dark appearance')).toBeChecked();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Logout' })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-1.8 refuses every mode while disabled', async () => {
    render(<Panel isLocked />);
    const user = userEvent.setup();
    await user.click(identity());
    const dark = screen.getByRole('menuitemradio', { name: 'Dark appearance' });
    expect(dark).toHaveAttribute('aria-disabled', 'true');
    await user.click(dark);
    expect(dark).not.toBeChecked();
  });
});
