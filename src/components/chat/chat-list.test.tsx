import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { HistoryGlyph, SparklesGlyph } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type ChatConversation, ChatList } from './chat-list.js';

const getNow = () => new Date('2026-04-20T10:30:00');

const conversations: ChatConversation[] = [
  {
    id: 'ana',
    title: 'Ana Lima',
    lastMessage: 'The museum opens at nine.',
    time: '2026-04-20T10:12:00',
    unreadCount: 2,
    participants: [{ id: 'ana', name: 'Ana Lima', presence: 'active' }],
  },
  {
    id: 'trip',
    title: 'Lisbon trip',
    lastMessage: 'Ben: I booked the café table.',
    time: '2026-04-19T18:00:00',
    unreadCount: 140,
    isMuted: true,
    participants: [
      { id: 'ben', name: 'Ben Ode' },
      { id: 'chen', name: 'Chen Wu' },
      { id: 'dia', name: 'Dia Rao' },
    ],
  },
  {
    id: 'helper',
    title: 'Travel helper',
    lastMessage: 'Here are three walking routes.',
    avatar: { name: 'Travel helper', shape: 'rounded' },
  },
];

const grid = () => screen.getByRole('grid', { name: 'Conversations' });
const row = (name: RegExp | string) => within(grid()).getByRole('row', { name });

const newTrip = (lastMessage?: string) => (
  <ChatList conversations={[{ id: 'new', title: 'New trip', lastMessage }]} />
);

describe('ChatList', () => {
  it('UIC-CHAT-16.1 UIC-CHAT-16.2 UIC-CHAT-16.10 draws a search field, New chat and a row per conversation', () => {
    const { container } = render(
      <ChatList
        conversations={conversations}
        showSearch
        onNew={() => {}}
        getNow={getNow}
        className="host"
        id="inbox"
        data-host-list="side"
      />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveClass('ui-chat-list', 'host');
    expect(root).toHaveAttribute('id', 'inbox');
    expect(root).toHaveAttribute('data-host-list', 'side');
    expect(screen.getByRole('searchbox', { name: 'Search conversations' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'New chat' })).toHaveClass('ui-chat-list__new');
    expect(grid()).toHaveClass('ui-chat-list__list');
    const rows = within(grid()).getAllByRole('row');
    expect(rows).toHaveLength(3);
    const ana = requireDefined(rows[0]);
    const trip = requireDefined(rows[1]);
    const helper = requireDefined(rows[2]);
    expect(ana.querySelector('.ui-chat-list__title')).toHaveTextContent('Ana Lima');
    expect(ana.querySelector('.ui-chat-list__time')).toHaveTextContent('18 minutes ago');
    expect(ana.querySelector('.ui-chat-list__preview')).toHaveTextContent(
      'The museum opens at nine.',
    );
    expect(ana.querySelector('.ui-chat-list__avatar')).toHaveAttribute('aria-hidden', 'true');
    expect(ana.querySelector('.ui-avatar')).toHaveAttribute('data-status', 'active');
    expect(ana).toHaveAttribute('data-unread', 'true');
    expect(ana).not.toHaveAttribute('data-muted');
    expect(trip).toHaveAttribute('data-muted', 'true');
    expect(trip.querySelector('.ui-avatar-group .ui-avatar-group__overflow')).toHaveTextContent(
      '+1',
    );
    expect(trip.querySelector('.ui-chat-list__unread')).toHaveTextContent('99+');
    expect(trip.querySelector('.ui-chat-list__muted')).toHaveAccessibleName('Muted');
    expect(helper).not.toHaveAttribute('data-unread');
    expect(helper.querySelector('.ui-avatar')).toHaveAttribute('data-shape', 'rounded');
    expect(helper.querySelector('.ui-chat-list__time')).toBeNull();
    expect(within(helper).queryByRole('button')).not.toBeInTheDocument();
    const time = container.querySelector('.ui-chat-list__time');
    expect(time).not.toHaveAttribute('id');
    expect(time).not.toHaveAttribute('value');
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat-list__header',
        'ui-chat-list__search',
        'ui-chat-list__new',
        'ui-chat-list__body',
        'ui-chat-list__list',
        'ui-chat-list__conversation',
        'ui-chat-list__avatar',
        'ui-chat-list__title',
        'ui-chat-list__time',
        'ui-chat-list__preview',
        'ui-chat-list__muted',
        'ui-chat-list__unread',
      ],
      callerAttributes: ['data-host-list'],
    });
  });

  it('UIC-CHAT-16.3 names each row by what it shows, then its last message', () => {
    render(<ChatList conversations={conversations} getNow={getNow} />);
    const ana = row(/^Ana Lima/);
    expect(ana).toHaveAccessibleName(
      'Ana Lima, Active, 2 unread messages, 18 minutes ago The museum opens at nine.',
    );
    expect(row(/^Lisbon trip/)).toHaveAccessibleName(
      'Lisbon trip, 140 unread messages, muted, 16 hours ago Ben: I booked the café table.',
    );
    expect(row(/^Travel helper/)).toHaveAccessibleName(
      'Travel helper Here are three walking routes.',
    );
    // The badge reads its count as words, hiding the bare number.
    const badge = ana.querySelector('.ui-chat-list__unread');
    expect(badge?.querySelector('.ui-badge__label')).toHaveAttribute('aria-hidden', 'true');
    expect(badge).toHaveTextContent('2 unread messages');
  });

  it('UIC-CHAT-16.3 follows a last message that comes, changes and goes in the row name', () => {
    const { rerender } = render(newTrip());
    const trip = row(/^New trip/);
    expect(trip).toHaveAccessibleName('New trip');
    rerender(newTrip('Two nights'));
    expect(trip).toHaveAccessibleName('New trip Two nights');
    rerender(newTrip('Three nights'));
    expect(trip).toHaveAccessibleName('New trip Three nights');
    rerender(newTrip());
    expect(trip).toHaveAccessibleName('New trip');
  });

  it('UIC-CHAT-16.3 reads the time with the caller fallback and zone in the row and its name', () => {
    const old: ChatConversation = { id: 'old', title: 'Old trip', time: '2026-04-16T09:00:00' };
    const { rerender } = render(<ChatList conversations={[old]} getNow={getNow} />);
    expect(row(/^Old trip/)).toHaveAccessibleName('Old trip, 4 days ago');
    rerender(
      <ChatList conversations={[old]} getNow={getNow} fallbackAfterDays={2} timeZone="UTC" />,
    );
    const time = row(/^Old trip/).querySelector('.ui-chat-list__time');
    expect(time).toHaveClass('ui-attribution');
    expect(time).toHaveTextContent('Apr 16, 2026, 9:00 AM');
    expect(row(/^Old trip/)).toHaveAccessibleName('Old trip, Apr 16, 2026, 9:00 AM');
  });

  it('UIC-CHAT-16.4 selects one conversation by press or key and reports it', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <ChatList
        conversations={conversations}
        onSelectionChange={onSelectionChange}
        getNow={getNow}
      />,
    );
    await user.click(row(/^Lisbon trip/));
    expect(onSelectionChange).toHaveBeenLastCalledWith('trip');
    expect(row(/^Lisbon trip/)).toHaveAttribute('aria-selected', 'true');
    expect(row(/^Lisbon trip/)).toHaveAttribute('data-selected', 'true');
    await user.click(row(/^Lisbon trip/));
    expect(row(/^Lisbon trip/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(row(/^Travel helper/)).toHaveFocus();
    expect(row(/^Lisbon trip/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenLastCalledWith('helper');
    await user.keyboard('{ArrowUp}{ArrowUp} ');
    expect(onSelectionChange).toHaveBeenLastCalledWith('ana');
    expect(row(/^Ana Lima/)).toHaveAttribute('aria-selected', 'true');
    expect(row(/^Travel helper/)).toHaveAttribute('aria-selected', 'false');
  });

  it('UIC-CHAT-16.4 shows the selection the host controls', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const { rerender } = render(
      <ChatList
        conversations={conversations}
        selectedKey="helper"
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(row(/^Travel helper/)).toHaveAttribute('aria-selected', 'true');
    await user.click(row(/^Ana Lima/));
    expect(onSelectionChange).toHaveBeenCalledWith('ana');
    expect(row(/^Travel helper/)).toHaveAttribute('aria-selected', 'true');
    rerender(<ChatList conversations={conversations} selectedKey={null} />);
    expect(row(/^Travel helper/)).toHaveAttribute('aria-selected', 'false');
  });

  it('UIC-CHAT-16.4 keeps the shown selection when the host stops controlling it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatList conversations={conversations} selectedKey="helper" />);
    await user.click(row(/^Ana Lima/));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rerender(<ChatList conversations={conversations} />);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('controlled to uncontrolled'),
    );
    warn.mockRestore();
    expect(row(/^Travel helper/)).toHaveAttribute('aria-selected', 'true');
    await user.click(row(/^Ana Lima/));
    expect(row(/^Ana Lima/)).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-CHAT-16.5 UIC-CHAT-16.3 is one tab stop with arrow keys and typeahead', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ChatList conversations={conversations} showSearch />
        <button type="button">After</button>
      </>,
    );
    await user.tab();
    expect(screen.getByRole('searchbox')).toHaveFocus();
    await user.tab();
    expect(row(/^Ana Lima/)).toHaveFocus();
    await user.keyboard('{End}');
    expect(row(/^Travel helper/)).toHaveFocus();
    await user.keyboard('{Home}');
    expect(row(/^Ana Lima/)).toHaveFocus();
    await user.keyboard('l');
    expect(row(/^Lisbon trip/)).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(row(/^Lisbon trip/)).toHaveFocus();
  });

  it('UIC-CHAT-16.6 UIC-CHAT-16.9 filters by title and last message, ignoring case and accents', async () => {
    const user = userEvent.setup();
    const { container } = render(<ChatList conversations={conversations} showSearch />);
    const search = screen.getByRole('searchbox', { name: 'Search conversations' });
    await user.type(search, 'CAFE');
    expect(within(grid()).getAllByRole('row')).toHaveLength(1);
    expect(row(/^Lisbon trip/).querySelector('mark')).toHaveTextContent('café');
    await user.clear(search);
    await user.type(search, 'lima');
    expect(
      within(grid())
        .getAllByRole('row')
        .map((item) => item.getAttribute('data-key')),
    ).toEqual(['ana']);
    await user.type(search, 'zzz');
    expect(within(grid()).getByRole('row')).toHaveTextContent('No matching conversations');
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain(
      'No matching conversations',
    );
    expect(container.querySelector('.ui-chat-list__empty')).not.toBeNull();
    await user.clear(search);
    expect(within(grid()).getAllByRole('row')).toHaveLength(3);
  });

  it('UIC-CHAT-16.6 keeps Enter in the search from submitting the form around the list', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form aria-label="Share" onSubmit={onSubmit}>
        <ChatList conversations={conversations} showSearch />
        <button type="submit">Send</button>
      </form>,
    );
    await user.type(screen.getByRole('searchbox'), 'lima{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(within(grid()).getAllByRole('row')).toHaveLength(1);
  });

  it('UIC-CHAT-16.6 keeps the conversations that hold every word of the search, in any order', async () => {
    const user = userEvent.setup();
    const items = [
      { id: 'a', title: 'Ana Lopez', lastMessage: 'The long loop' },
      { id: 'b', title: 'Ana Reed', lastMessage: 'See you' },
    ];
    render(<ChatList conversations={items} showSearch />);
    const search = screen.getByRole('searchbox');
    await user.type(search, 'loop ana');
    expect(within(grid()).getAllByRole('row')).toHaveLength(1);
    expect(row(/^Ana Lopez/)).toBeVisible();
    await user.type(search, ' reed');
    expect(within(grid()).getByRole('row')).toHaveTextContent('No matching conversations');
  });

  it('UIC-CHAT-16.2 UIC-CHAT-16.6 refreshes the search when a host replaces entries in place', async () => {
    const user = userEvent.setup();
    const items = [
      { id: 'a', title: 'Alpha' },
      { id: 'b', title: 'Beta' },
    ];
    const onSelectionChange = vi.fn();
    const view = () => (
      <ChatList conversations={items} onSelectionChange={onSelectionChange} showSearch />
    );
    const { rerender } = render(view());
    await user.type(screen.getByRole('searchbox'), 'Alpha');
    expect(row('Alpha')).toBeVisible();
    items[0] = { id: 'a', title: 'Renamed' };
    items[1] = { id: 'b', title: 'Alpha 2' };
    rerender(view());
    expect(within(grid()).getAllByRole('row')).toHaveLength(1);
    await user.click(row('Alpha 2'));
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('UIC-CHAT-16.6 reports the search to a host that searches itself', async () => {
    const user = userEvent.setup();
    const onSearchChange = vi.fn();
    render(<ChatList conversations={conversations} onSearchChange={onSearchChange} showSearch />);
    await user.type(screen.getByRole('searchbox'), 'zz');
    expect(onSearchChange).toHaveBeenLastCalledWith('zz');
    expect(within(grid()).getAllByRole('row')).toHaveLength(3);
  });

  it('UIC-CHAT-16.6 searches only while its field shows', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatList conversations={conversations} showSearch />);
    await user.type(screen.getByRole('searchbox'), 'zz');
    expect(within(grid()).getByRole('row')).toHaveTextContent('No matching conversations');
    // The field goes with its text still in it: nothing is left to clear it with.
    rerender(<ChatList conversations={conversations} />);
    expect(within(grid()).getAllByRole('row')).toHaveLength(3);
  });

  it.each(['resolve', 'reject'] as const)(
    'UIC-CHAT-16.11 tracks another window’s promise through %s',
    async (outcome) => {
      const user = userEvent.setup();
      const frame = document.createElement('iframe');
      document.body.append(frame);
      try {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a same-origin iframe has a complete window realm
        const owner = requireDefined(frame.contentWindow) as Window & typeof globalThis;
        const pending = deferred();
        const request = owner.Promise.resolve(pending.promise);
        expect(request).not.toBeInstanceOf(Promise);
        const onLoadMoreError = vi.fn();
        const { container } = render(
          <ChatList
            conversations={conversations}
            onLoadMore={() => request}
            onLoadMoreError={onLoadMoreError}
          />,
        );
        const button = screen.getByRole('button', { name: 'Load more' });
        await user.click(button);
        expect(button).toHaveAccessibleName('Loading');
        expect(container.firstElementChild).toHaveAttribute('data-loading-more', 'true');
        expect(container.querySelectorAll('.ui-chat-list__skeleton')).toHaveLength(2);
        const error = new Error('offline');
        await act(async () => {
          if (outcome === 'reject') pending.reject(error);
          else pending.resolve();
        });
        expect(button).toHaveAccessibleName('Load more');
        expect(container.firstElementChild).not.toHaveAttribute('data-loading-more');
        expect(container.querySelectorAll('.ui-chat-list__skeleton')).toHaveLength(0);
        expect(onLoadMoreError.mock.calls).toEqual(outcome === 'reject' ? [[error]] : []);
      } finally {
        frame.remove();
      }
    },
  );

  it('UIC-CHAT-16.11 hands a failed load to onLoadMoreError', async () => {
    const user = userEvent.setup();
    const refusal = new Error('offline');
    const onLoadMoreError = vi.fn();
    render(
      <ChatList
        conversations={conversations}
        onLoadMore={() => Promise.reject(refusal)}
        onLoadMoreError={onLoadMoreError}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(onLoadMoreError).toHaveBeenCalledWith(refusal));
  });

  it('UIC-CHAT-16.7 starts a new conversation', async () => {
    const user = userEvent.setup();
    const onNew = vi.fn();
    render(<ChatList conversations={[]} onNew={onNew} />);
    const button = screen.getByRole('button', { name: 'New chat' });
    expect(button.querySelector('[data-glyph]')).toHaveAttribute('data-glyph', 'plus');
    await user.click(button);
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-16.8 stands placeholder rows in for loading conversations', () => {
    const { container } = render(<ChatList conversations={conversations} loadingState="loading" />);
    expect(container.firstElementChild).toHaveAttribute('data-loading', 'true');
    expect(container.firstElementChild).toHaveAttribute('data-loading-rows', 'titles');
    const placeholders = container.querySelectorAll('.ui-chat-list__skeleton');
    expect(placeholders).toHaveLength(6);
    expect(placeholders[0]).toHaveAttribute('aria-hidden', 'true');
    expect(placeholders[0]?.querySelector('.ui-chat-list__skeleton-start')).toBeNull();
    expect(placeholders[0]?.querySelectorAll('.ui-skeleton-text__line')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Loading conversations');
    expect(container.querySelector('[aria-busy="true"] [role="status"]')).toBeNull();
    expect(screen.queryByRole('row', { name: /Ana Lima/ })).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-list__skeleton', 'ui-chat-list__skeleton-text'],
    });
  });

  it('UIC-CHAT-16.8 shapes the placeholder rows by loadingRows', () => {
    const { container, rerender } = render(
      <ChatList conversations={[]} loadingState="loading" loadingRows="icons" />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('data-loading-rows', 'icons');
    const start = container.querySelector('.ui-chat-list__skeleton-start');
    expect(start).toHaveAttribute('data-shape', 'rectangle');
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat-list__skeleton',
        'ui-chat-list__skeleton-start',
        'ui-chat-list__skeleton-text',
      ],
    });
    rerender(<ChatList conversations={[]} loadingState="loading" loadingRows="avatars" />);
    const avatarRow = container.querySelector('.ui-chat-list__skeleton');
    expect(avatarRow?.querySelector('.ui-chat-list__skeleton-start')).toHaveAttribute(
      'data-shape',
      'circle',
    );
    expect(avatarRow?.querySelectorAll('.ui-skeleton-text__line')).toHaveLength(2);
    rerender(<ChatList conversations={[]} />);
    expect(root).not.toHaveAttribute('data-loading-rows');
  });

  it('UIC-CHAT-16.11 moves focus to the row listed last when Load more leaves with the last page', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const first = conversations.slice(0, 2);
    const { rerender } = render(<ChatList conversations={first} onLoadMore={onLoadMore} />);
    screen.getByRole('button', { name: 'Load more' }).focus();
    await user.keyboard('{Enter}');
    expect(onLoadMore).toHaveBeenCalledOnce();
    rerender(<ChatList conversations={conversations} />);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Lisbon trip/ })).toHaveFocus();
  });

  it('UIC-CHAT-16.11 keeps focus where the new rows start when Load more leaves after they come', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const { rerender } = render(
      <ChatList conversations={conversations.slice(0, 2)} onLoadMore={onLoadMore} />,
    );
    screen.getByRole('button', { name: 'Load more' }).focus();
    await user.keyboard('{Enter}');
    rerender(<ChatList conversations={conversations} onLoadMore={onLoadMore} />);
    rerender(<ChatList conversations={conversations} />);
    expect(row(/^Lisbon trip/)).toHaveFocus();
  });

  it('UIC-CHAT-16.11 moves focus to the grid when Load more leaves an empty list', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatList conversations={[]} onLoadMore={vi.fn()} />);
    screen.getByRole('button', { name: 'Load more' }).focus();
    await user.keyboard('{Enter}');
    rerender(<ChatList conversations={[]} />);
    expect(screen.getByRole('grid', { name: 'Conversations' })).toHaveFocus();
  });

  it('UIC-CHAT-16.11 follows the rows with placeholder rows while isLoadingMore', () => {
    const onLoadMore = vi.fn();
    const { container, rerender } = render(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} />,
    );
    const root = container.firstElementChild;
    expect(root).not.toHaveAttribute('data-loading-more');
    expect(container.querySelectorAll('.ui-chat-list__skeleton')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('');
    rerender(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} loadingState="loadingMore" />,
    );
    expect(root).toHaveAttribute('data-loading-more', 'true');
    expect(root).toHaveAttribute('data-loading-rows', 'titles');
    expect(container.querySelectorAll('.ui-chat-list__skeleton')).toHaveLength(2);
    expect(screen.getByRole('row', { name: /Ana Lima/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading more conversations');
    const button = screen.getByRole('button', { name: 'Loading' });
    expect(button).toHaveAttribute('data-pending', 'true');
    expect(within(button).getByRole('progressbar')).toHaveAccessibleName(
      'Loading more conversations',
    );
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat-list__body',
        'ui-chat-list__skeleton',
        'ui-chat-list__skeleton-text',
        'ui-chat-list__load-more',
      ],
    });
    rerender(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} loadingState="loading" />,
    );
    expect(root).not.toHaveAttribute('data-loading-more');
  });

  it('UIC-CHAT-16.9 shows the empty state without conversations', () => {
    const { container, rerender } = render(<ChatList conversations={[]} />);
    expect(grid()).toHaveAttribute('data-empty', 'true');
    expect(within(grid()).getByRole('row')).toHaveTextContent('No conversations yet');
    expectHooksMatchSpec(container, 'CHAT', { slots: ['ui-chat-list__empty'] });
    rerender(<ChatList conversations={[]} emptyState={<p>Say hello to your team.</p>} />);
    expect(container.querySelector('.ui-chat-list__empty')).toHaveTextContent(
      'Say hello to your team.',
    );
  });

  it('UIC-CHAT-16.1 takes its names from the labelling props and the provider', () => {
    const { rerender } = render(
      <UiProvider messages={{ conversations: 'Unterhaltungen', newChat: 'Neu' }}>
        <ChatList conversations={[]} onNew={() => {}} />
      </UiProvider>,
    );
    expect(screen.getByRole('grid', { name: 'Unterhaltungen' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Neu' })).toBeVisible();
    rerender(
      <>
        <h2 id="inbox-title">Inbox</h2>
        <ChatList conversations={[]} aria-labelledby="inbox-title" />
      </>,
    );
    expect(screen.getByRole('grid', { name: 'Inbox' })).toBeVisible();
  });

  it('UIC-CHAT-16.1 UIC-CHAT-16.6 leaves the search out unless asked and the header without its parts', () => {
    const { container } = render(<ChatList conversations={conversations} />);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(container.querySelector('.ui-chat-list__header')).toBeNull();
  });

  it('UIC-CHAT-16.2 UIC-CHAT-16.3 draws a title alone, an icon at the start, the status mark and the activity', () => {
    const { container } = render(
      <ChatList
        conversations={[
          { id: 'plain', title: 'Sourdough starter schedule' },
          { id: 'icon', title: 'Weekend hiking routes', icon: SparklesGlyph },
          {
            id: 'status',
            title: 'Repotting a fig tree',
            status: { icon: HistoryGlyph, label: 'Earlier versions' },
            activity: 'Working',
          },
        ]}
      />,
    );
    const plain = row('Sourdough starter schedule');
    expect(plain.querySelector('.ui-chat-list__avatar')).toBeNull();
    expect(plain.querySelector('.ui-avatar')).toBeNull();
    const icon = row('Weekend hiking routes');
    expect(icon.querySelector('.ui-chat-list__avatar')).toHaveAttribute('aria-hidden', 'true');
    expect(icon.querySelector('.ui-chat-list__avatar [data-glyph]')).toHaveAttribute(
      'data-glyph',
      'sparkles',
    );
    const status = row('Repotting a fig tree, Earlier versions, Working');
    const mark = status.querySelector('.ui-chat-list__status');
    expect(mark).toHaveAccessibleName('Earlier versions');
    expect(mark?.querySelector('[data-glyph]')).toHaveAttribute('data-glyph', 'history');
    const activity = status.querySelector('.ui-chat-list__activity');
    expect(activity).toHaveAttribute('aria-hidden', 'true');
    expect(activity?.querySelectorAll('.ui-chat-list__activity-dot')).toHaveLength(3);
    expect(plain.querySelector('.ui-chat-list__activity')).toBeNull();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat-list__avatar',
        'ui-chat-list__status',
        'ui-chat-list__activity',
        'ui-chat-list__activity-dot',
      ],
    });
  });

  it('UIC-CHAT-16.12 shows a heading that names the list unless a label does', () => {
    const { container, rerender } = render(
      <ChatList conversations={conversations} heading="Recents" />,
    );
    expect(container.querySelector('.ui-chat-list__heading')).toHaveTextContent('Recents');
    expect(screen.getByRole('grid', { name: 'Recents' })).toBeVisible();
    expectHooksMatchSpec(container, 'CHAT', { slots: ['ui-chat-list__heading'] });
    rerender(<ChatList conversations={conversations} heading="Recents" aria-label="History" />);
    expect(screen.getByRole('grid', { name: 'History' })).toBeVisible();
  });

  it('UIC-CHAT-16.11 asks for more conversations from the Load more row', async () => {
    const user = userEvent.setup();
    const page = deferred();
    const onLoadMore = vi.fn(() => page.promise);
    const { container, rerender } = render(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('data-has-more', 'true');
    const button = screen.getByRole('button', { name: 'Load more' });
    expect(button).toHaveClass('ui-chat-list__load-more', 'ui-load-more');
    expect(button.parentElement).toHaveClass('ui-chat-list__body');
    await user.click(button);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(button).toHaveAttribute('data-pending', 'true'));
    expect(root).toHaveAttribute('data-loading-more', 'true');
    expect(button).toHaveAccessibleName('Loading');
    expect(container.querySelectorAll('.ui-chat-list__skeleton')).toHaveLength(2);
    await act(async () => page.resolve());
    expect(button).not.toHaveAttribute('data-pending');
    expect(root).not.toHaveAttribute('data-loading-more');
    expect(button).toHaveAccessibleName('Load more');
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-list__body', 'ui-chat-list__load-more'],
    });
    rerender(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} loadingState="loading" />,
    );
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    rerender(<ChatList conversations={conversations} />);
    expect(root).not.toHaveAttribute('data-has-more');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-16.11 fades the last rows only when enabled', () => {
    const onLoadMore = vi.fn();
    const { container, rerender } = render(
      <ChatList conversations={conversations} onLoadMore={onLoadMore} />,
    );
    const root = container.firstElementChild;
    expect(root).not.toHaveAttribute('data-edge-fades');
    rerender(<ChatList conversations={conversations} onLoadMore={onLoadMore} showEdgeFades />);
    expect(root).toHaveAttribute('data-edge-fades', 'true');
    expectHooksMatchSpec(container, 'CHAT');
  });
});
