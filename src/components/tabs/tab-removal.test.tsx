import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { Tabs, TabsContent, TabsList, type TabsListProps, TabsTrigger } from './tabs.js';

const tab = (name: string) => screen.getByRole('tab', { name });
const action = (name: string) => screen.getByRole('menuitem', { name });

function Documents({ pinned = true, ...list }: TabsListProps & { pinned?: boolean }) {
  return (
    <Tabs layout="fill" disabledKeys={['locked']}>
      <TabsList aria-label="Documents" {...list}>
        <TabsTrigger id="home" isPinned={pinned}>
          Home
        </TabsTrigger>
        <TabsTrigger id={1}>First</TabsTrigger>
        <TabsTrigger id="1">Second</TabsTrigger>
        <TabsTrigger id="index" isRemovable={false}>
          Index
        </TabsTrigger>
        <TabsTrigger id="locked">Locked</TabsTrigger>
        <TabsTrigger id="notes" isDisabled>
          Notes
        </TabsTrigger>
        <TabsTrigger id="a b">Third</TabsTrigger>
      </TabsList>
      <TabsContent id="home">Summary</TabsContent>
    </Tabs>
  );
}

function Closing({ onAdd, confirmed = true }: { onAdd?: () => void; confirmed?: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <Tabs>
      <TabsList aria-label="Pages" onAdd={onAdd} onRemoveTabs={() => setOpen(false)}>
        {(open || !confirmed) && <TabsTrigger id="first">First</TabsTrigger>}
        <TabsTrigger id="locked" isDisabled>
          Locked
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function ConfirmationPage({ confirmed }: { confirmed: boolean }) {
  return (
    <>
      <Closing confirmed={confirmed} />
      <button type="button">Elsewhere</button>
    </>
  );
}

function Pages({
  keep,
  onSelectionChange,
}: {
  keep?: string;
  onSelectionChange: (key: Key) => void;
}) {
  const [pages, setPages] = useState(['A', 'B', 'C', 'D']);
  const [selected, setSelected] = useState<Key>('B');
  return (
    <Tabs
      selectedKey={selected}
      onSelectionChange={(key) => {
        setSelected(key);
        onSelectionChange(key);
      }}
    >
      <TabsList
        aria-label="Pages"
        onAdd={() => setPages(['A'])}
        onRemoveTabs={({ keys }) => setPages(pages.filter((page) => !keys.includes(page)))}
      >
        {pages.map((page) => (
          <TabsTrigger id={page} key={page} isPinned={page === keep}>
            {page}
          </TabsTrigger>
        ))}
      </TabsList>
      {pages.map((page) => (
        <TabsContent id={page} key={page}>
          Page {page}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Pages whose panels hold a field, and a host button that closes the page being read. */
function Forms({ names, shown }: { names: readonly string[]; shown?: string }) {
  return (
    <Tabs selectedKey={shown}>
      <TabsList aria-label="Forms">
        {names.map((name) => (
          <TabsTrigger id={name} key={name}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {names.map((name) => (
        <TabsContent id={name} key={name}>
          <input aria-label={`${name} field`} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

describe('a tab that closes while focus is in its panel', () => {
  it('UIC-TABS-2.8 moves focus to the tab selected in its place', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Forms names={['A', 'B', 'C']} />);
    await user.click(tab('B'));
    await user.click(screen.getByRole('textbox', { name: 'B field' }));
    rerender(<Forms names={['A', 'C']} />);
    await waitFor(() => expect(tab('C')).toHaveFocus());
    expect(tab('C')).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-TABS-2.8 waits for the selection when a frame comes before it is drawn', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Forms names={['A', 'B', 'C']} />);
    await user.click(tab('B'));
    await user.click(screen.getByRole('textbox', { name: 'B field' }));
    vi.spyOn(window, 'requestAnimationFrame').mockImplementationOnce((frame) => {
      queueMicrotask(() => frame(performance.now()));
      return 0;
    });
    rerender(<Forms names={['A', 'C']} />);
    await waitFor(() => expect(tab('C')).toHaveFocus());
  });

  it('UIC-TABS-2.8 moves focus to the tab the host selects, and to the list once it is empty', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Forms names={['A', 'B', 'C']} shown="B" />);
    await user.click(screen.getByRole('textbox', { name: 'B field' }));
    rerender(<Forms names={['A', 'C']} shown="A" />);
    await waitFor(() => expect(tab('A')).toHaveFocus());
    await user.click(screen.getByRole('textbox', { name: 'A field' }));
    rerender(<Forms names={[]} />);
    await waitFor(() => expect(screen.getByRole('tablist')).toHaveFocus());
  });

  it('UIC-TABS-2.8 leaves focus that was not in the panel where it is', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Forms names={['A', 'B', 'C']} />);
    await user.click(screen.getByRole('textbox', { name: 'A field' }));
    act(() => screen.getByRole('textbox', { name: 'A field' }).blur());
    rerender(<Forms names={['B', 'C']} />);
    await waitFor(() => expect(tab('B')).toHaveAttribute('aria-selected', 'true'));
    expect(document.body).toHaveFocus();
  });
});

describe('Tab closing', () => {
  it('UIC-TABS-2.8 cancels link navigation on the close mark', async () => {
    const user = userEvent.setup();
    const onRemoveTabs = vi.fn();
    render(
      <Tabs>
        <TabsList aria-label="Documents" onRemoveTabs={onRemoveTabs}>
          <TabsTrigger id="home">Home</TabsTrigger>
          <TabsTrigger id="draft" href="#draft">
            Draft
          </TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const draft = tab('Draft');
    expect(draft).toHaveAttribute('href', '#draft');
    const clicks: MouseEvent[] = [];
    draft.addEventListener('click', (event) => clicks.push(event), { capture: true, once: true });
    await user.click(htmlElement(draft.querySelector('.ui-tabs__remove')));
    expect(clicks[0]?.defaultPrevented).toBe(true);
    expect(onRemoveTabs).toHaveBeenCalledExactlyOnceWith({
      type: 'close',
      key: 'draft',
      keys: ['draft'],
    });
    expect(tab('Home')).toHaveAttribute('aria-selected', 'true');
  });

  it.each(['Delete', 'click'])(
    'UIC-TABS-2.8 moves to Add after %s leaves disabled tabs',
    async (method) => {
      const user = userEvent.setup();
      render(<Closing onAdd={vi.fn()} />);
      await user.tab();
      if (method === 'Delete') await user.keyboard('{Delete}');
      else await user.click(htmlElement(tab('First').querySelector('.ui-tabs__remove')));
      expect(tab('Locked')).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Add tab' })).toHaveFocus();
    },
  );

  it.each([true, false])(
    'UIC-TABS-3.12 recovers only lost focus after confirmation (moved away: %s)',
    async (moved) => {
      const user = userEvent.setup();
      const { rerender } = render(<ConfirmationPage confirmed={false} />);
      await user.tab();
      await user.keyboard('{Shift>}{F10}{/Shift}{End}{Enter}');
      await waitFor(() => expect(tab('First')).toHaveFocus());
      const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
      if (moved) await user.click(elsewhere);
      rerender(<ConfirmationPage confirmed />);
      expect(screen.queryByRole('tab', { name: 'First' })).not.toBeInTheDocument();
      expect(moved ? elsewhere : screen.getByRole('tablist')).toHaveFocus();
    },
  );

  it('UIC-TABS-1.8 UIC-TABS-3.12 publishes the layout and keeps protected tabs out of direct removal', async () => {
    const user = userEvent.setup();
    const onRemoveTabs = vi.fn();
    const { container } = render(<Documents onRemoveTabs={onRemoveTabs} />);
    expectHooksMatchSpec(container, 'TABS', { slots: ['list', 'tab', 'remove', 'panel'] });
    expect(container.querySelector('.ui-tabs')).toHaveAttribute('data-layout', 'fill');
    expect(tab('Home')).toHaveAttribute('data-pinned', 'true');
    for (const name of ['Home', 'Index']) {
      const item = tab(name);
      expect(item).toHaveAttribute('aria-keyshortcuts', 'Shift+F10');
      expect(item.querySelector('.ui-tabs__remove')).toBeNull();
      await user.click(item);
      await user.keyboard('{Delete}{Backspace}');
    }
    expect(onRemoveTabs).not.toHaveBeenCalled();
    await user.click(tab('First'));
    await user.keyboard('{Delete}');
    expect(onRemoveTabs).toHaveBeenCalledExactlyOnceWith({ type: 'close', key: 1, keys: [1] });
  });

  it.each([
    ['Close', 'close', ['1']],
    ['Close others', 'close-others', [1, 'a b']],
    ['Close all', 'close-all', [1, '1', 'a b']],
  ] as const)(
    'UIC-TABS-3.12 reports %s once with the original typed keys in order',
    async (name, type, keys) => {
      const user = userEvent.setup();
      const onRemoveTabs = vi.fn();
      const onRemove = vi.fn();
      render(<Documents onRemoveTabs={onRemoveTabs} onRemove={onRemove} />);
      await user.pointer({ target: tab('Second'), keys: '[MouseRight]' });
      await user.click(action(name));
      expect(onRemoveTabs).toHaveBeenCalledExactlyOnceWith({ type, key: '1', keys });
      expect(onRemove).not.toHaveBeenCalled();
    },
  );

  it('UIC-TABS-3.12 disables empty requests and rechecks eligibility in an open menu', async () => {
    const user = userEvent.setup();
    const onRemoveTabs = vi.fn();
    const { rerender } = render(<Documents pinned={false} onRemoveTabs={onRemoveTabs} />);
    await user.tab();
    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(action('Close')).not.toHaveAttribute('aria-disabled');
    rerender(<Documents onRemoveTabs={onRemoveTabs} />);
    expect(action('Close')).toHaveAttribute('aria-disabled', 'true');
    await user.click(action('Close others'));
    expect(onRemoveTabs).toHaveBeenCalledExactlyOnceWith({
      type: 'close-others',
      key: 'home',
      keys: [1, '1', 'a b'],
    });
  });

  it('UIC-TABS-3.12 allows hosts to customize localized close entries', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider messages={{ closeOtherTabs: 'Close remaining tabs' }}>
        <Tabs>
          <TabsList
            aria-label="Pages"
            onRemoveTabs={vi.fn()}
            getMenuItems={(_key, entries) => entries.filter((entry) => entry.id !== 'close-all')}
          >
            <TabsTrigger id="one">Page</TabsTrigger>
          </TabsList>
        </Tabs>
      </UiProvider>,
    );
    await user.tab();
    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(action('Close remaining tabs')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('menuitem', { name: 'Close all' })).not.toBeInTheDocument();
  });

  it('UIC-TABS-3.12 UIC-TABS-2.8 guards single-tab removal when a tab is pinned', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<Documents onRemove={onRemove} getMenuItems={(_key, entries) => entries} />);
    await user.tab();
    await user.keyboard('{Delete}{Shift>}{F10}{/Shift}');
    expect(action('Delete')).toHaveAttribute('aria-disabled', 'true');
    expect(onRemove).not.toHaveBeenCalled();
  });

  it.each([
    ['Close', 'C'],
    ['Close all', 'D'],
  ] as const)(
    'UIC-TABS-3.12 UIC-TABS-2.8 hands focus and selection to a successor on %s',
    async (name, next) => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(<Pages keep="D" onSelectionChange={onSelectionChange} />);
      await user.tab();
      await user.keyboard('{Shift>}{F10}{/Shift}');
      await user.click(action(name));
      await waitFor(() => expect(tab(next)).toHaveFocus());
      expect(screen.getByRole('tabpanel')).toHaveTextContent(`Page ${next}`);
      expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(next);
    },
  );

  it('UIC-TABS-3.12 keeps focus on the list when only disabled tabs remain', async () => {
    const user = userEvent.setup();
    render(<Closing />);
    await user.tab();
    await user.keyboard('{Shift>}{F10}{/Shift}{End}{Enter}');
    await waitFor(() => expect(screen.getByRole('tablist')).toHaveFocus());
    expect(tab('Locked')).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-TABS-3.12 UIC-TABS-2.8 hands focus to Add tab when Close all empties the list', async () => {
    const user = userEvent.setup();
    render(<Pages onSelectionChange={vi.fn()} />);
    await user.tab();
    await user.keyboard('{Shift>}{F10}{/Shift}{End}{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add tab' })).toHaveFocus());
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });
});
