import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderChat } from '../../../test/chat-fixtures.js';
import { stubElementSize } from '../../../test/element-size.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { toHistoryAge } from './chat-history-menu.js';
import type { ChatConversation } from './chat-list-row.js';

installEditorDom();

/** 2026-03-02 10:05 UTC. */
const getNow = () => new Date('2026-03-02T10:05:00Z');

const recent: ChatConversation[] = [
  { id: 'c1', title: 'Packing list', time: '2026-03-02T10:02:00Z' },
  { id: 'c2', title: 'Café by the river', time: '2026-03-01T14:05:00+02:00' },
  { id: 'c3', title: 'Café on the square', time: '2026-02-26T10:05:00Z' },
  { id: 'c4', title: 'Tickets', time: '2026-02-02T10:05:00Z' },
  { id: 'c5', title: 'Budget', time: '2026-01-30T10:05:00Z' },
  { id: 'c6', title: 'Notes', time: 'unknown' },
];

function renderHistory(historyMenu: readonly ChatConversation[], conversationId = 'c1') {
  const onOpenHistory = vi.fn();
  const onHistorySelect = vi.fn();
  const view = renderChat({
    getNow,
    conversationId,
    historyMenu,
    onOpenHistory,
    onHistorySelect,
  });
  const open = async () => {
    await view.user.click(screen.getByRole('button', { name: 'Chat history' }));
    const search = await screen.findByRole('searchbox', { name: 'Search recent chats' });
    expect(search).toHaveFocus();
    return search;
  };
  return { ...view, onOpenHistory, onHistorySelect, open };
}

/** The conversation rows; an empty list's message is an option of its own. */
const options = () =>
  screen.queryAllByRole('option').filter((option) => option.matches('.ui-chat__history-item'));
/** Waits for the option the search field points at to read `text`. */
const expectActive = (search: HTMLElement, text: string) =>
  waitFor(() =>
    expect(
      document.getElementById(search.getAttribute('aria-activedescendant') ?? ''),
    ).toHaveTextContent(text),
  );

describe('Chat history menu', () => {
  it('UIC-CHAT-5.5 leaves the Enter that confirms a composed word to the input method', async () => {
    const { open, onHistorySelect, user } = renderHistory(recent);
    const search = await open();
    await user.type(search, 'tick');
    await expectActive(search, 'Tickets');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(search, { key: 'Enter', keyCode: 229 });
    expect(onHistorySelect).not.toHaveBeenCalled();
    expect(search).toBeInTheDocument();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    const isUnhandled = fireEvent.keyDown(search, { key: 'Escape', isComposing: true });
    expect(isUnhandled).toBe(false);
    expect(search).toHaveValue('tick');
    await user.keyboard('{Enter}');
    expect(onHistorySelect).toHaveBeenCalledExactlyOnceWith('c4');
  });

  it('UIC-CHAT-5.5 lists the recent chats with their ages and the current one selected', async () => {
    const { open, onOpenHistory, container } = renderHistory(recent);
    expect(container.querySelector('.ui-chat__history')).toHaveClass('ui-button');
    await open();
    expect(onOpenHistory).toHaveBeenCalledOnce();
    const rows = options().map((option) => [
      within(option).getByText(/./, { selector: '.ui-chat__history-title' }).textContent,
      option.querySelector('.ui-chat__history-time')?.textContent ?? null,
      option.getAttribute('aria-selected'),
    ]);
    expect(rows).toEqual([
      ['Packing list', '3m', 'true'],
      ['Café by the river', '22h', 'false'],
      ['Café on the square', '4d', 'false'],
      ['Tickets', '4w', 'false'],
      ['Budget', '1mo', 'false'],
      ['Notes', null, 'false'],
    ]);
    expect(screen.getByRole('option', { name: 'Tickets' })).toHaveAccessibleDescription('4w');
  });

  it('UIC-CHAT-5.5 filters by every term ignoring case and accents, and picks with the keys', async () => {
    const { open, user, onHistorySelect } = renderHistory(recent);
    const search = await open();
    await user.keyboard('CAFE');
    expect(options().map((option) => option.textContent)).toEqual([
      'Café by the river22h',
      'Café on the square4d',
    ]);
    await expectActive(search, 'Café by the river');
    await user.keyboard('{ArrowDown}');
    await expectActive(search, 'Café on the square');
    expect(search).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onHistorySelect).toHaveBeenCalledWith('c3');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await open();
    await user.keyboard('river square');
    expect(within(screen.getByRole('listbox')).getByRole('option')).toHaveTextContent(
      'No matching conversations',
    );
    expect(screen.getByRole('status')).toHaveTextContent('No matching conversations');
    await user.clear(screen.getByRole('searchbox'));
    await user.keyboard('square café');
    expect(options()).toHaveLength(1);
  });

  it('UIC-CHAT-5.5 reports a click, the current chat included, and closes', async () => {
    const { open, user, onHistorySelect } = renderHistory(recent);
    await open();
    await user.click(screen.getByRole('option', { name: 'Tickets' }));
    expect(onHistorySelect).toHaveBeenLastCalledWith('c4');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await open();
    await user.click(screen.getByRole('option', { name: 'Packing list' }));
    expect(onHistorySelect).toHaveBeenLastCalledWith('c1');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('UIC-CHAT-5.5 says when there is nothing to list, closes on Escape and wraps the keys', async () => {
    const { open, user, onHistorySelect, rerenderWith } = renderHistory([]);
    await open();
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Chat history' })).toHaveFocus());
    const trips = Array.from({ length: 40 }, (_, index) => ({
      id: String(index + 1),
      title: `Trip ${index + 1}`,
    }));
    rerenderWith({ getNow, historyMenu: trips, onHistorySelect });
    await open();
    await user.keyboard('missing');
    expect(screen.getByRole('listbox')).toHaveTextContent('No matching conversations');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(onHistorySelect).not.toHaveBeenCalled();
    const search = await open();
    await expectActive(search, 'Trip 1');
    await user.keyboard('{ArrowUp}');
    await expectActive(search, 'Trip 40');
    await user.keyboard('{Enter}');
    expect(onHistorySelect).toHaveBeenCalledWith('40');
  });

  it('UIC-CHAT-5.5 counts ages in whole units with 30-day months and 365-day years', () => {
    const minute = 60_000;
    const day = 24 * 60 * minute;
    expect(toHistoryAge(-5 * minute)).toEqual({ unit: 'now', count: 0 });
    expect(toHistoryAge(59_999)).toEqual({ unit: 'now', count: 0 });
    expect(toHistoryAge(59 * minute)).toEqual({ unit: 'minute', count: 59 });
    expect(toHistoryAge(day - 1)).toEqual({ unit: 'hour', count: 23 });
    expect(toHistoryAge(6 * day)).toEqual({ unit: 'day', count: 6 });
    expect(toHistoryAge(29 * day)).toEqual({ unit: 'week', count: 4 });
    expect(toHistoryAge(364 * day)).toEqual({ unit: 'month', count: 12 });
    expect(toHistoryAge(800 * day)).toEqual({ unit: 'year', count: 2 });
  });

  it.each([
    ['c3', 'Café on the square'],
    ['elsewhere', 'Packing list'],
  ])(
    'UIC-CHAT-5.5 starts on the row of the current conversation, else on the first: %s',
    async (id, title) => {
      const { open } = renderHistory(recent, id);
      await expectActive(await open(), title);
    },
  );

  it('UIC-CHAT-5.5 draws only the rows in view of a menu of more than 100 conversations', async () => {
    stubElementSize(300, 320);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(32);
    const many = Array.from({ length: 300 }, (_, index) => ({
      id: `t${index + 1}`,
      title: `Trip ${index + 1}`,
    }));
    const { open, onHistorySelect, user } = renderHistory(many, 't1');
    const search = await open();
    const menuList = screen.getByRole('listbox', { name: 'Chat history' });
    expect(menuList).toHaveAttribute('data-virtualized', 'true');
    expect(options().length).toBeGreaterThan(5);
    expect(options().length).toBeLessThan(40);
    // Up wraps from the first row to the last one, which was not drawn.
    await expectActive(search, 'Trip 1');
    await user.keyboard('{ArrowUp}');
    await expectActive(search, 'Trip 300');
    // The narrowed list stays the one that opened.
    await user.type(search, '277');
    await expectActive(search, 'Trip 277');
    expect(menuList).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(onHistorySelect).toHaveBeenCalledExactlyOnceWith('t277');
  });
});
