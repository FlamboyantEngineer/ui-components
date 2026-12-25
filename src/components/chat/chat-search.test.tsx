import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { article, message, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const notes = [
  message('s1', 'ana', { text: 'Meet at the café', createdAt: '2026-04-20T09:00:00' }),
  message('s2', 'ben', { text: 'Which cafe?', createdAt: '2026-04-20T09:10:00' }),
  message('s3', 'sam', { text: 'The one by the river' }),
  message('s4', 'ana', { text: 'The cafe by the river', createdAt: '2026-04-20T10:20:00' }),
];

const findBox = () => screen.getByRole('searchbox', { name: 'Search this conversation' });

const searchToggle = () => screen.getByRole('button', { name: 'Search this conversation' });

describe('Chat search', () => {
  it('UIC-CHAT-5.2 UIC-CHAT-5.3 shows search without an empty heading', () => {
    const { rerenderWith } = renderChat({ showSearch: true });
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search this conversation' })).toBeVisible();
    rerenderWith({ showSearch: true, title: 'Trip' });
    expect(screen.getByRole('heading', { name: 'Trip', level: 3 })).toBeVisible();
  });

  it.each([
    { conversationId: 'other', showSearch: true },
    { conversationId: 'home', showSearch: false },
    { conversationId: 'other', showSearch: false },
  ])(
    'UIC-CHAT-5.3 resets search on a conversation switch or disablement ($conversationId, $showSearch)',
    async (next) => {
      const props = { messages: notes, conversationId: 'home', showSearch: true };
      const { user, rerenderWith, container } = renderChat(props);
      await user.click(searchToggle());
      await user.type(findBox(), 'cafe{Enter}');
      rerenderWith({ ...props, messages: [...notes] });
      expect(article('s1')).toHaveAttribute('data-highlighted', 'true');
      rerenderWith({ ...props, ...next });
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
      expect(container.querySelector('mark')).toBeNull();
      expect(container.querySelector('[data-highlighted]')).toBeNull();
      rerenderWith(props);
      await user.click(searchToggle());
      expect(findBox()).toHaveValue('');
      await user.type(findBox(), 'cafe');
      expect(article('s4')).toHaveAttribute('data-highlighted', 'true');
    },
  );

  it('UIC-CHAT-5.3 opens a find bar, highlights the newest match and keeps focus in the box', async () => {
    const { user, container } = renderChat({ messages: notes, showSearch: true });
    const toggle = screen.getByRole('button', { name: 'Search this conversation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute(
      'aria-controls',
      container.querySelector('.ui-chat__search')?.id,
    );
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('CAFE');
    expect(container.querySelector('.ui-find-bar__status')).toHaveTextContent('3 of 3');
    expect(article('s4')).toHaveAttribute('data-highlighted', 'true');
    expect(article('s1').querySelector('mark')).toHaveTextContent('café');
    expect(findBox()).toHaveFocus();
  });

  it('UIC-CHAT-5.3 UIC-MESSAGE-COMPOSER-10.1 marks the terms in links, tables, code and reference chips', async () => {
    const text =
      'See TRIP-4 and the [harbour map](https://example.com/map).\n\n| Stop | Note |\n| --- | --- |\n| Harbour | `harbour-pass` |';
    const start = text.indexOf('TRIP-4');
    const { user } = renderChat({
      messages: [
        message('r1', 'ana', {
          parts: [
            {
              type: 'text',
              text,
              tokens: [{ kind: 'reference', id: 'trip', label: 'TRIP-4', start, end: start + 6 }],
            },
            { type: 'code', code: 'stop = "harbour"' },
          ],
        }),
      ],
      showSearch: true,
      getReference: () => ({ name: 'Harbour walk' }),
    });
    await user.click(searchToggle());
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('harbour');
    const marked = [...article('r1').querySelectorAll('mark')];
    const inside = (selector: string) => marked.filter((mark) => mark.closest(selector) !== null);
    expect(inside('a[href="https://example.com/map"]').map((mark) => mark.textContent)).toEqual([
      'harbour',
    ]);
    expect(inside('td').map((mark) => mark.textContent)).toEqual(['Harbour', 'harbour']);
    expect(inside('td code').map((mark) => mark.textContent)).toEqual(['harbour']);
    expect(inside('.ui-message-reference').map((mark) => mark.textContent)).toEqual(['Harbour']);
    expect(inside('.ui-code-block').map((mark) => mark.textContent)).toEqual(['harbour']);
  });

  it('UIC-CHAT-5.3 steps through the matches with Enter and Shift+Enter, wrapping around', async () => {
    const { user, container } = renderChat({ messages: notes, showSearch: true });
    await user.click(screen.getByRole('button', { name: 'Search this conversation' }));
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('river');
    const status = container.querySelector('.ui-find-bar__status');
    expect(status).toHaveTextContent('2 of 2');
    await user.keyboard('{Enter}');
    expect(status).toHaveTextContent('1 of 2');
    expect(article('s3')).toHaveAttribute('data-highlighted', 'true');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(article('s4')).toHaveAttribute('data-highlighted', 'true');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(article('s3')).toHaveAttribute('data-highlighted', 'true');
  });

  it('UIC-CHAT-1.12 closes onto the search button when the match is in an inert transcript', async () => {
    const { user } = renderChat({ messages: notes, showSearch: true, isTranscriptInert: true });
    const toggle = screen.getByRole('button', { name: 'Search this conversation' });
    await user.click(toggle);
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('which{Escape}');
    expect(toggle).toHaveFocus();
  });

  it('UIC-CHAT-5.3 closes onto the current match, or the search button without one', async () => {
    const { user, container } = renderChat({ messages: notes, showSearch: true });
    const toggle = screen.getByRole('button', { name: 'Search this conversation' });
    await user.click(toggle);
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('which{Escape}');
    expect(container.querySelector('.ui-chat__search')).toBeNull();
    expect(article('s2')).toHaveFocus();
    expect(article('s2')).not.toHaveAttribute('data-highlighted');
    expect(article('s2').querySelector('mark')).toBeNull();
    await user.click(toggle);
    await waitFor(() => expect(findBox()).toHaveFocus());
    await user.keyboard('lighthouse');
    expect(container.querySelector('.ui-find-bar__status')).toHaveTextContent('No results');
    await user.click(toggle);
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
