import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { Menu, MenuItem } from '../menu/menu.js';
import { type ChatConversation, ChatList, type ChatListProps } from './chat-list.js';

const trips = (count: number): ChatConversation[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    title: `Trip ${index + 1}`,
  }));

/** The list with a menu on each row. */
const list = (props: Partial<ChatListProps>) => (
  <ChatList
    conversations={[]}
    renderContextMenu={(conversation) => (
      <Menu>
        <MenuItem id="rename">Rename {conversation.title}</MenuItem>
      </Menu>
    )}
    {...props}
  />
);

// An open menu hides the list from assistive technology.
const grid = () => screen.getByRole('grid', { name: 'Conversations', hidden: true });
const rows = () => within(grid()).getAllByRole('row', { hidden: true });
const row = (title: string) => within(grid()).findByRole('row', { name: title });

describe('ChatList with a long list', { timeout: 15_000 }, () => {
  // jsdom lays nothing out: a view of ten rows, each 36 pixels high.
  beforeEach(() => {
    stubElementSize(300, 360);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(36);
  });

  it('UIC-CHAT-16.13 draws only the rows in view above 100 conversations', () => {
    const { container, rerender } = render(list({ conversations: trips(100) }));
    expect(rows()).toHaveLength(100);
    expect(grid()).not.toHaveAttribute('data-virtualized');
    rerender(list({ conversations: trips(1000), selectedKey: 't2' }));
    expect(grid()).toHaveAttribute('data-virtualized', 'true');
    expect(rows().length).toBeGreaterThan(5);
    expect(rows().length).toBeLessThan(40);
    expect(rows()[1]).toHaveAttribute('aria-selected', 'true');
    expect(rows()[1]).toHaveAttribute('aria-rowindex', '2');
    expectHooksMatchSpec(container, 'CHAT', { slots: [] });
  });

  it('UIC-CHAT-16.13 reaches rows it has not drawn by keys, typeahead and Tab', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(list({ conversations: trips(400), selectedKey: 't250', onSelectionChange }));
    expect(within(grid()).queryByRole('row', { name: 'Trip 250' })).not.toBeInTheDocument();
    await user.tab();
    await waitFor(async () => expect(await row('Trip 250')).toHaveFocus());
    expect(await row('Trip 250')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    await waitFor(async () => expect(await row('Trip 400')).toHaveFocus());
    await user.keyboard('{Home}');
    await waitFor(async () => expect(await row('Trip 1')).toHaveFocus());
    await user.keyboard('Trip 377');
    await waitFor(async () => expect(await row('Trip 377')).toHaveFocus());
    expect(onSelectionChange).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('t377');
  });

  it('UIC-CHAT-16.13 counts the conversations a search leaves', async () => {
    const user = userEvent.setup();
    render(list({ conversations: trips(300), showSearch: true }));
    const search = screen.getByRole('searchbox', { name: 'Search conversations' });
    await user.type(search, '299');
    expect(rows()).toHaveLength(1);
    expect(grid()).not.toHaveAttribute('data-virtualized');
    await user.clear(search);
    expect(grid()).toHaveAttribute('data-virtualized', 'true');
    expect(search).toHaveFocus();
  });

  it('UIC-CHAT-16.13 keeps the row of an open menu while it is scrolled away, for its focus', async () => {
    const user = userEvent.setup();
    render(list({ conversations: trips(300) }));
    await user.tab();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const third = await row('Trip 3');
    await waitFor(() => expect(third).toHaveFocus());
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu', { name: 'Actions for Trip 3' });
    grid().scrollTop = 3600;
    fireEvent.scroll(grid());
    await waitFor(() => expect(rows().at(-1)).toHaveAccessibleName(/^Trip 1\d\d$/));
    expect(menu).toBeInTheDocument();
    expect(third).toBeInTheDocument();
    expect(third).toHaveAttribute('data-menu-open', 'true');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(third).toHaveFocus());
  });

  it('UIC-CHAT-16.13 keeps a place scrolled to just before the press that passes 100', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatList conversations={trips(100)} />);
    await user.tab();
    // A scroll the browser has not reported yet, as focusing a control scrolls it into view.
    grid().scrollTop = 720;
    await user.keyboard('{ArrowDown}');
    rerender(<ChatList conversations={trips(101)} />);
    expect(grid()).toHaveAttribute('data-virtualized', 'true');
    await waitFor(() => expect(grid().scrollTop).toBe(720));
  });

  it('UIC-CHAT-16.13 UIC-LIST-ROW-3.6 waits for an open menu to close before it virtualizes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(list({ conversations: trips(100) }));
    await user.tab();
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu', { name: 'Actions for Trip 1' });
    rerender(list({ conversations: trips(101) }));
    expect(rows()).toHaveLength(101);
    expect(menu).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(grid()).toHaveAttribute('data-virtualized', 'true'));
    await waitFor(async () => expect(await row('Trip 1')).toHaveFocus());
  });

  it.each([
    // A list drawn whole, which the last page takes past the threshold and mounts afresh.
    { before: 80, after: 130 },
    // A list drawn in part already.
    { before: 150, after: 300 },
  ])(
    'UIC-CHAT-16.13 UIC-CHAT-16.11 hands focus from Load more to row $before of $after',
    async ({ before, after }) => {
      // Every row fits the view, as the reader has scrolled down to Load more.
      stubElementSize(300, 36 * after);
      vi.stubGlobal('innerHeight', 36 * after);
      const user = userEvent.setup();
      const onLoadMore = vi.fn();
      const { rerender } = render(list({ conversations: trips(before), onLoadMore }));
      const loadMore = screen.getByRole('button', { name: 'Load more' });
      act(() => loadMore.focus());
      await user.keyboard('{Enter}');
      expect(onLoadMore).toHaveBeenCalledOnce();
      rerender(list({ conversations: trips(after) }));
      expect(loadMore).not.toBeInTheDocument();
      await waitFor(async () => expect(await row(`Trip ${before}`)).toHaveFocus());
      await user.keyboard('{ArrowDown}');
      await waitFor(async () => expect(await row(`Trip ${before + 1}`)).toHaveFocus());
    },
  );
});
