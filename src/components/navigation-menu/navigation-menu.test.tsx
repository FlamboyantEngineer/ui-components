import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { stubReportedSize } from '../../../test/observers.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { NavigationMenu, type NavigationMenuProps } from './navigation-menu.js';
import { NavigationMenuItem, NavigationMenuLink } from './navigation-menu-items.js';

function Menu(props: Partial<NavigationMenuProps> & { showGuides?: boolean }) {
  const { showGuides = true, ...rest } = props;
  return (
    <>
      <NavigationMenu aria-label="Site" {...rest}>
        <NavigationMenuLink href="/" isCurrent>
          Home
        </NavigationMenuLink>
        <NavigationMenuItem id="fruit" label="Fruit">
          <p>Seasonal picks from the orchard.</p>
          <NavigationMenuLink href="/fruit/apples">Apples</NavigationMenuLink>
          <NavigationMenuLink href="/fruit/pears">Pears</NavigationMenuLink>
        </NavigationMenuItem>
        {showGuides ? (
          <NavigationMenuItem id="guides" label="Guides">
            <NavigationMenuLink href="/guides/pruning">Pruning</NavigationMenuLink>
          </NavigationMenuItem>
        ) : null}
        <NavigationMenuItem id="archive" label="Archive" isDisabled>
          <NavigationMenuLink href="/archive">Old notes</NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenu>
      <button type="button">Outside</button>
    </>
  );
}

const trigger = (name: string) => screen.getByRole('button', { name });

describe('NavigationMenu', () => {
  it('UIC-NAVIGATION-MENU-1.1 UIC-NAVIGATION-MENU-1.2 renders a named landmark with items, triggers and panels', () => {
    const { container } = render(<Menu defaultOpenKey="fruit" />);
    const nav = screen.getByRole('navigation', { name: 'Site' });
    expect(nav.tagName).toBe('NAV');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    const fruit = trigger('Fruit');
    expect(fruit).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(fruit.getAttribute('aria-controls') ?? '');
    expect(panel).toHaveTextContent('Seasonal picks from the orchard.');
    expect(fruit.closest('li')).toHaveAttribute('data-open', 'true');
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Pruning' })).not.toBeInTheDocument();
    expect(trigger('Archive')).toBeDisabled();
    expect(trigger('Archive').closest('li')).toHaveAttribute('data-disabled', 'true');
    expectHooksMatchSpec(container, 'NAVIGATION-MENU', { slots: 'all' });
  });

  it('UIC-NAVIGATION-MENU-1.3 renders links with the current page and provider routing', async () => {
    const user = userEvent.setup();
    const navigate = vi.fn();
    render(
      <UiProvider navigate={navigate}>
        <Menu defaultOpenKey="fruit" />
      </UiProvider>,
    );
    const home = screen.getByRole('link', { name: 'Home' });
    expect(home).toHaveAttribute('aria-current', 'page');
    expect(home).toHaveAttribute('data-current', 'true');
    expect(home.closest('li')).toHaveAttribute('data-current', 'true');
    const apples = screen.getByRole('link', { name: 'Apples' });
    expect(apples.closest('li')).toBe(trigger('Fruit').closest('li'));
    await user.click(apples);
    expect(navigate).toHaveBeenCalledWith('/fruit/apples', undefined);
  });

  it('UIC-NAVIGATION-MENU-2.1 keeps one panel open and reports the open key', async () => {
    const user = userEvent.setup();
    const onOpenKeyChange = vi.fn<(key: Key | null) => void>();
    const { container } = render(<Menu onOpenKeyChange={onOpenKeyChange} openOnHover={false} />);
    const root = container.querySelector('.ui-navigation-menu');
    expect(root).not.toHaveAttribute('data-open');
    await user.click(trigger('Fruit'));
    expect(onOpenKeyChange).toHaveBeenLastCalledWith('fruit');
    expect(root).toHaveAttribute('data-open', 'true');
    await user.click(trigger('Guides'));
    expect(onOpenKeyChange).toHaveBeenLastCalledWith('guides');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'true');
    await user.click(trigger('Guides'));
    expect(onOpenKeyChange).toHaveBeenLastCalledWith(null);
    expect(root).not.toHaveAttribute('data-open');
  });

  it('UIC-NAVIGATION-MENU-2.1 follows a controlled open key', () => {
    const { rerender } = render(<Menu openKey="fruit" />);
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    rerender(<Menu openKey={null} />);
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.2 opens with the keyboard and tabs into the open panel', async () => {
    const user = userEvent.setup();
    render(<Menu openOnHover={false} />);
    await user.tab();
    await user.tab();
    expect(trigger('Fruit')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Apples' })).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(trigger('Guides')).toHaveFocus();
  });

  it('UIC-NAVIGATION-MENU-2.3 opens on a resting pointer and closes after the grace delay', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Menu />);
    await user.hover(trigger('Fruit'));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    // Into the panel and onto the next item: the open panel switches at once.
    await user.hover(screen.getByRole('link', { name: 'Apples' }));
    await user.hover(trigger('Guides'));
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'true');
    await user.unhover(trigger('Guides'));
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'true');
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.3 cancels a delayed open when the host changes the menu or removes its target', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const change = vi.fn();
    const { rerender } = render(<Menu openKey={null} onOpenKeyChange={change} />);
    await user.hover(trigger('Guides'));
    rerender(<Menu openKey={null} showGuides={false} onOpenKeyChange={change} />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(change).not.toHaveBeenCalled();
    rerender(<Menu openKey={null} onOpenKeyChange={change} />);
    await user.hover(trigger('Guides'));
    rerender(<Menu openKey="fruit" onOpenKeyChange={change} />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(change).not.toHaveBeenCalled();
    rerender(<Menu openKey={null} onOpenKeyChange={change} />);
    await user.hover(trigger('Fruit'));
    rerender(<Menu openKey={null} openOnHover={false} onOpenKeyChange={change} />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(change).not.toHaveBeenCalled();
  });

  it('UIC-NAVIGATION-MENU-2.3 leaves a panel the host reopened after a prior hover', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const change = vi.fn();
    const { rerender } = render(<Menu openKey={null} onOpenKeyChange={change} />);
    await user.hover(trigger('Fruit'));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(change).toHaveBeenCalledWith('fruit');
    rerender(<Menu openKey="fruit" onOpenKeyChange={change} />);
    rerender(<Menu openKey={null} onOpenKeyChange={change} />);
    rerender(<Menu openKey="fruit" onOpenKeyChange={change} />);
    await user.unhover(trigger('Fruit'));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('UIC-NAVIGATION-MENU-2.3 leaves a later host opening alone after the pointer leaves a declined hover', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const change = vi.fn();
    const { rerender } = render(<Menu openKey={null} onOpenKeyChange={change} />);
    await user.hover(trigger('Fruit'));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(change.mock.calls).toEqual([['fruit']]);
    await user.unhover(trigger('Fruit'));
    rerender(<Menu openKey="fruit" onOpenKeyChange={change} />);
    await user.hover(trigger('Guides'));
    expect(change.mock.calls).toEqual([['fruit']]);
  });

  it('UIC-NAVIGATION-MENU-2.3 pins a hovered panel once focus moves into it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Menu />);
    await user.hover(trigger('Fruit'));
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    act(() => screen.getByRole('link', { name: 'Apples' }).focus());
    await user.unhover(trigger('Fruit'));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Apples' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.3 pins a hovered panel on press and ignores a disabled item', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Menu />);
    await user.hover(trigger('Fruit'));
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    await user.click(trigger('Fruit'));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    await user.unhover(trigger('Fruit'));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    await user.click(trigger('Fruit'));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await user.hover(trigger('Archive'));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(trigger('Archive')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.3 UIC-NAVIGATION-MENU-2.5 opens on hover once the pressed item is gone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rerender } = render(<Menu />);
    await user.click(trigger('Guides'));
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'true');
    rerender(<Menu showGuides={false} />);
    await user.hover(trigger('Fruit'));
    // The menu is closed, so the item opens after the delay, not at once.
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-NAVIGATION-MENU-2.4 closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<Menu defaultOpenKey="fruit" />);
    await user.click(screen.getByText('Seasonal picks from the orchard.'));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    screen.getByRole('link', { name: 'Pears' }).focus();
    await user.keyboard('{Escape}');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    expect(trigger('Fruit')).toHaveFocus();
  });
  it('UIC-NAVIGATION-MENU-2.4 leaves an Escape the panel handled, or a composing one, alone', async () => {
    const user = userEvent.setup();
    render(<Menu defaultOpenKey="fruit" />);
    const pears = screen.getByRole('link', { name: 'Pears' });
    act(() => pears.focus());
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing
    fireEvent.keyDown(pears, { key: 'Escape', isComposing: true });
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    pears.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    await user.keyboard('{Escape}');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.4 closes on a press outside, focus leaving and a link press', async () => {
    const user = userEvent.setup();
    render(<Menu defaultOpenKey="fruit" openOnHover={false} />);
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger('Fruit'));
    act(() => screen.getByRole('button', { name: 'Outside' }).focus());
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger('Fruit'));
    await user.click(screen.getByRole('link', { name: 'Pears' }));
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-NAVIGATION-MENU-2.5 shows closed when the open item is removed', () => {
    const { container, rerender } = render(<Menu openKey="guides" />);
    const root = container.querySelector('.ui-navigation-menu');
    expect(root).toHaveAttribute('data-open', 'true');
    rerender(<Menu openKey="guides" showGuides={false} />);
    expect(root).not.toHaveAttribute('data-open');
    rerender(<Menu openKey="guides" />);
    expect(trigger('Guides')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-NAVIGATION-MENU-3.1 publishes the open panel size', async () => {
    const user = userEvent.setup();
    stubReportedSize({ width: 316, height: 116 }, { width: 320, height: 120 });
    const { container } = render(<Menu openOnHover={false} />);
    const root = container.querySelector<HTMLElement>('.ui-navigation-menu');
    expect(root?.style.getPropertyValue('--ui-navigation-menu-panel-width')).toBe('');
    await user.click(trigger('Fruit'));
    expect(root?.style.getPropertyValue('--ui-navigation-menu-panel-width')).toBe('320px');
    expect(root?.style.getPropertyValue('--ui-navigation-menu-panel-height')).toBe('120px');
    await user.click(trigger('Fruit'));
    expect(root?.style.getPropertyValue('--ui-navigation-menu-panel-width')).toBe('');
  });

  it('UIC-NAVIGATION-MENU-2.4 keeps the panel open around a menu opened inside it', async () => {
    const user = userEvent.setup();
    render(
      <NavigationMenu aria-label="Site" defaultOpenKey="fruit">
        <NavigationMenuItem id="fruit" label="Fruit">
          <DropdownMenu label="Sort" items={[{ id: 'name', label: 'By name' }]} />
        </NavigationMenuItem>
      </NavigationMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'Sort' }));
    expect(screen.getByRole('menu')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    // React Aria returns the focus a frame after the menu left.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sort' })).toHaveFocus());
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(trigger('Fruit')).toHaveAttribute('aria-expanded', 'false');
  });
});
