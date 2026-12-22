import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderController } from '../../../test/chat-controller-fixtures.js';
import {
  article,
  assistantPeople,
  conversation,
  message,
  renderChat,
} from '../../../test/chat-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { readMenuIcons } from '../../../test/menu-fixtures.js';
import { collectImports, collectPackages } from '../../../test/module-imports.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import type {
  ChatMessageData,
  ChatPart,
  ChatRequestTarget,
  ChatToolRenderer,
} from './chat-parts.js';

installEditorDom();

const assistantChat = { participants: assistantPeople, currentUserId: 'sam' };

const awaiting: ChatMessageData = {
  id: 'r1',
  authorId: 'helper',
  createdAt: '2026-04-20T10:01:00',
  status: 'streaming',
  parts: [
    {
      type: 'tool-call',
      id: 'book',
      name: 'book_table',
      label: 'Book a table',
      status: 'approval-requested',
      approval: { scopeLabel: 'this trip' },
    },
  ],
};

/** A reply that asks one question, as card `ask` of message `r2`. */
function askingReply(question: string, labels: [string, string]): ChatMessageData {
  return {
    id: 'r2',
    authorId: 'helper',
    createdAt: '2026-04-20T10:02:00',
    status: 'complete',
    parts: [
      {
        type: 'question',
        id: 'ask',
        status: 'pending',
        questions: [
          {
            id: 'pace',
            question,
            selectionMode: 'single',
            options: labels.map((label) => ({ id: label.toLowerCase(), label })),
          },
        ],
      },
    ],
  };
}

const toggle = () => screen.queryByRole('button', { name: 'Thought for 4 s' });

const steps = (hotels: 'running' | 'failed'): ChatPart[] => [
  {
    type: 'reasoning',
    id: 'plan',
    text: 'Trains first.',
    status: 'complete',
    durationMs: 1000,
  },
  {
    type: 'tool-call',
    id: 'trains',
    name: 'search_trains',
    label: 'Search trains',
    status: 'succeeded',
    durationMs: 1000,
  },
  {
    type: 'tool-call',
    id: 'hotels',
    name: 'search_hotels',
    label: 'Search hotels',
    status: hotels,
    error: hotels === 'failed' ? 'The hotel service timed out.' : undefined,
  },
];

const group = () =>
  within(article('w1')).getByRole('button', { name: /^(Working…|Used a tool, 1 step not done)$/ });

const error = () => within(article('w1')).getByText('The hotel service timed out.');

const indicator = () => htmlElement(document.querySelector('.ui-chat__typing'));

const line = () => article('r').querySelector('.ui-chat__status');

const hotels = () => within(article('w1')).getByRole('button', { name: /^Search hotels/ });

describe('Chat', () => {
  it('UIC-CHAT-1.1 ships from its own entry point and stays out of the package root', () => {
    const root = [...collectImports(join(process.cwd(), 'src/index.ts'))];
    for (const file of ['chat.tsx', 'chat-composer.tsx']) {
      expect(root).not.toContain(join(process.cwd(), 'src/components/chat', file));
    }
    const optionalPeers = /^(prosemirror-|@handlewithcare\/react-prosemirror|react-reconciler)/;
    expect(collectPackages('src/index.ts').filter((name) => optionalPeers.test(name))).toEqual([]);
    expect(collectPackages('src/components/chat/index.ts')).toContain('prosemirror-state');
    const entry = readFileSync(join(process.cwd(), 'src/components/chat/index.ts'), 'utf8');
    expect(entry).toMatch(/export \{ Chat, ChatHeader \}/);
  });

  it('UIC-CHAT-1.2 UIC-CHAT-6.1 lays out the header, transcript, activity, queue and composer', () => {
    const { container } = renderChat({
      id: 'team',
      className: 'caller',
      'data-testid': 'probe',
      title: 'Hiking group',
      showSearch: true,
      typingIds: ['ana'],
      queue: [{ id: 'q1', text: 'And lunch?' }],
      onQueueChange: () => undefined,
    });
    const root = htmlElement(container.querySelector('.ui-chat'));
    expect(root).toHaveAttribute('id', 'team');
    expect(root).toHaveClass('caller');
    expect(root).toHaveAttribute('data-testid', 'probe');
    const order = [...root.children].map((child) => child.className.split(' ')[0]);
    expect(order).toEqual([
      'ui-chat-header',
      'ui-chat-transcript',
      'ui-chat-typing-indicator',
      'ui-chat__compose',
    ]);
    expect(screen.getByRole('feed', { name: 'Hiking group' })).toBeInTheDocument();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat__transcript',
        'ui-chat__typing',
        'ui-chat__queue',
        'ui-chat__progress',
        'ui-chat__composer',
        'ui-chat__search-toggle',
      ],
      callerAttributes: ['data-testid'],
    });
  });

  it("UIC-CHAT-1.9 draws the caller's disclaimer last, under the composer and outside the feed", () => {
    const note = 'AI can make mistakes. Check important information.';
    const { container } = renderChat({ ...assistantChat, disclaimer: note });
    const root = htmlElement(container.querySelector('.ui-chat'));
    const last = htmlElement(root.lastElementChild);
    expect(last).toHaveClass('ui-chat__disclaimer');
    expect(last).toHaveTextContent(note);
    expect(last.previousElementSibling).toHaveClass('ui-chat__compose');
    expect(within(screen.getByRole('feed')).queryByText(note)).not.toBeInTheDocument();
    // Ordinary content: no live region announces it again as replies stream.
    expect(last.closest('[aria-live], [role="status"], [role="alert"], [role="log"]')).toBeNull();
    expect(last.querySelector('[aria-live]')).toBeNull();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat__transcript',
        'ui-chat__typing',
        'ui-chat__progress',
        'ui-chat__composer',
        'ui-chat__disclaimer',
      ],
    });
  });

  it('UIC-CHAT-1.9 draws nothing without a disclaimer', () => {
    for (const disclaimer of [undefined, null, false, '']) {
      const { container, unmount } = renderChat({ ...assistantChat, disclaimer });
      expect(container.querySelector('.ui-chat__disclaimer')).toBeNull();
      unmount();
    }
  });

  it('UIC-CHAT-1.9 keeps the disclaimer in an empty conversation and without a composer', () => {
    const { container } = renderChat({
      ...assistantChat,
      messages: [],
      onSend: undefined,
      emptyState: 'Ask anything',
      disclaimer: <a href="#terms">How answers are made</a>,
    });
    const disclaimer = htmlElement(container.querySelector('.ui-chat__disclaimer'));
    expect(within(disclaimer).getByRole('link', { name: 'How answers are made' })).toBeVisible();
  });

  it('UIC-CHAT-1.2 names the feed by the caller, else the title, else the provider string', () => {
    const { rerenderWith } = renderChat({ 'aria-label': 'Team chat', title: 'Hikers' });
    expect(screen.getByRole('feed', { name: 'Team chat' })).toBeInTheDocument();
    rerenderWith({});
    expect(screen.getByRole('feed', { name: 'Conversation' })).toBeInTheDocument();
  });

  it('UIC-CHAT-1.3 draws each author from their participant and the origin from the reader', () => {
    renderChat({
      ...assistantChat,
      messages: [message('a1', 'sam'), message('a2', 'helper'), message('a3', undefined)],
    });
    expect(article('a1')).toHaveAttribute('data-origin', 'sent');
    expect(article('a2')).toHaveAttribute('data-origin', 'received');
    expect(article('a3')).toHaveAttribute('data-origin', 'system');
    expect(article('a2').querySelector('.ui-avatar')).toHaveAttribute('data-shape', 'rounded');
    expect(article('a2')).toHaveAccessibleName(/^Trip helper, /);
  });

  it('UIC-CHAT-1.4 keeps a reply that waits for the reader out of busy and offers Retry', async () => {
    const failed = message('f1', 'sam', { delivery: 'failed' });
    const broken = message('e1', 'helper', { status: 'error', error: 'The service is busy.' });
    const { user, onRetry } = renderChat({
      ...assistantChat,
      messages: [failed, awaiting, broken],
    });
    expect(article('r1')).toHaveAttribute('data-status', 'complete');
    expect(article('r1')).not.toHaveAttribute('aria-busy');
    expect(within(article('e1')).getByText('The service is busy.')).toBeVisible();
    await user.click(within(article('e1')).getByRole('button', { name: 'Retry' }));
    await user.click(within(article('f1')).getByRole('button', { name: 'Retry' }));
    expect(onRetry.mock.calls).toEqual([['e1'], ['f1']]);
  });

  it('UIC-CHAT-1.5 draws the parts with the chat callbacks, the DOM ids prefixed', async () => {
    const approvals: ChatRequestTarget[] = [];
    const { user } = renderChat({
      ...assistantChat,
      messages: [awaiting],
      onApprove: (id) => {
        approvals.push(id);
      },
    });
    expect(document.querySelector('.ui-chat-tool-call')).toHaveClass('ui-chat-tool-call');
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(approvals).toEqual([{ messageId: 'r1', partId: 'book' }]);
  });

  it('UIC-CHAT-1.5 ignores a custom tool handler saved before a conversation switch', () => {
    const onApprove = vi.fn();
    const renderTool = vi.fn<ChatToolRenderer['render']>(() => null);
    const props = {
      ...assistantChat,
      messages: [awaiting],
      onApprove,
      toolRenderers: { book_table: { render: renderTool, replaces: 'card' as const } },
    };
    const { rerenderWith } = renderChat({ ...props, conversationId: 'east' });
    const previous = renderTool.mock.lastCall?.[1].onApprove;
    expect(previous).toBeDefined();
    rerenderWith({ ...props, conversationId: 'west' });
    rerenderWith({ ...props, conversationId: 'east' });
    void previous?.();
    expect(onApprove).not.toHaveBeenCalled();
    void renderTool.mock.lastCall?.[1].onApprove?.();
    expect(onApprove).toHaveBeenCalledWith({ messageId: 'r1', partId: 'book' });
  });

  it('UIC-CHAT-1.5 ignores a saved tool handler across controller resets with the same messages', () => {
    const { result, send } = renderController({ initialMessages: [awaiting] });
    const renderTool = vi.fn<ChatToolRenderer['render']>(() => null);
    const toolRenderers = { book_table: { render: renderTool, replaces: 'card' as const } };
    const { rerenderWith } = renderChat({
      ...assistantChat,
      ...result.current.props,
      toolRenderers,
    });
    const previous = renderTool.mock.lastCall?.[1].onApprove;
    expect(previous).toBeDefined();
    act(() => result.current.resetConversation(result.current.messages));
    rerenderWith({ ...assistantChat, ...result.current.props, toolRenderers });
    act(() => void previous?.());
    expect(send).not.toHaveBeenCalled();
    act(() => void renderTool.mock.lastCall?.[1].onApprove?.());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-1.5 awaits answers through onAnswerQuestion and keeps cards to their conversation', async () => {
    const accepted = new Promise<void>(() => {});
    const onAnswerQuestion = vi
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- the probe records whatever value the component hands it
      .fn<(target: ChatRequestTarget, answers: unknown) => Promise<void>>()
      .mockRejectedValueOnce(new Error('The helper is offline.'))
      .mockReturnValueOnce(accepted)
      .mockResolvedValue(undefined);
    const trip = askingReply('How full should each day be?', ['Calm', 'Packed']);
    const { user, rerenderWith } = renderChat({ ...assistantChat, messages: [trip] });
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
    const props = { ...assistantChat, conversationId: 'trip', messages: [trip], onAnswerQuestion };
    rerenderWith(props);
    await user.click(screen.getByRole('radio', { name: 'Packed' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The helper is offline.');
    expect(screen.getByRole('radio', { name: 'Packed' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswerQuestion).toHaveBeenLastCalledWith({ messageId: trip.id, partId: 'ask' }, [
      { questionId: 'pace', optionIds: ['packed'] },
    ]);
    expect(document.querySelector('.ui-chat-question')).toHaveAttribute('data-submitting', 'true');
    const other = askingReply('When should the tour start?', ['Morning', 'Evening']);
    rerenderWith({ ...props, conversationId: 'tour', messages: [other] });
    const card = document.querySelector('.ui-chat-question');
    expect(card).not.toHaveAttribute('data-submitting');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswerQuestion).toHaveBeenCalledTimes(3);
    expect(onAnswerQuestion).toHaveBeenLastCalledWith({ messageId: trip.id, partId: 'ask' }, [
      { questionId: 'pace', optionIds: ['evening'] },
    ]);
  });

  it('UIC-CHAT-1.5 keeps the reader’s open and closed parts across remounts', async () => {
    const thought: ChatMessageData = {
      ...message('t1', 'helper'),
      parts: [
        { type: 'reasoning', id: 'why', text: 'Calm days.', status: 'complete', durationMs: 4000 },
      ],
    };
    const { user, rerenderWith } = renderChat({ ...assistantChat, messages: [thought] });
    await user.click(htmlElement(toggle()));
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    rerenderWith({ ...assistantChat, messages: [] });
    expect(toggle()).toBeNull();
    rerenderWith({ ...assistantChat, messages: [thought] });
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-CHAT-1.5 UIC-CHAT-29.4 keeps a failed call a collapsed row as the final answer arrives', async () => {
    const running = {
      ...message('w1', 'helper'),
      status: 'streaming' as const,
      parts: steps('running'),
    };
    const final: ChatMessageData = {
      ...running,
      status: 'complete',
      parts: [...steps('failed'), { type: 'text', text: 'Take the 8:05; no hotel answered.' }],
    };
    const { user, rerenderWith } = renderChat({ ...assistantChat, messages: [running] });
    expect(group()).toHaveAccessibleName('Working…');
    expect(group()).toHaveAttribute('aria-expanded', 'true');
    rerenderWith({ ...assistantChat, messages: [final] });
    expect(group()).toHaveAccessibleName('Used a tool, 1 step not done');
    expect(group()).toHaveAttribute('aria-expanded', 'false');
    await user.click(group());
    expect(hotels()).toHaveAttribute('aria-expanded', 'false');
    expect(error()).not.toBeVisible();
    await user.click(hotels());
    expect(error()).toBeVisible();
    rerenderWith({ ...assistantChat, messages: [] });
    rerenderWith({ ...assistantChat, messages: [final] });
    expect(group()).toHaveAttribute('aria-expanded', 'true');
    expect(error()).toBeVisible();
  });

  it('UIC-CHAT-1.6 separates days, marks the first unread message and groups by author', () => {
    const { container } = renderChat({
      messages: [
        ...conversation,
        message('m4', 'ben', { text: 'And water.', createdAt: '2026-04-20T10:11:00' }),
      ],
      firstUnreadId: 'm3',
    });
    const separators = container.querySelectorAll('.ui-chat-date-separator');
    expect([...separators].map((separator) => separator.textContent)).toEqual([
      'Yesterday',
      'Today',
    ]);
    const divider = container.querySelector('.ui-chat-unread-divider');
    expect(divider?.nextElementSibling).toBe(article('m3'));
    expect(article('m3')).toHaveAttribute('data-group-position', 'first');
    expect(article('m4')).toHaveAttribute('data-group-position', 'last');
  });

  it('UIC-CHAT-1.7 anchors in an assistant chat, follows between people, and Escape goes to the composer', async () => {
    const { container, rerenderWith, user } = renderChat();
    expect(container.querySelector('.ui-chat-transcript__spacer')).toBeNull();
    act(() => article('m3').focus());
    await user.keyboard('{Escape}');
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus();
    rerenderWith({ ...assistantChat, messages: [message('a', 'helper')] });
    expect(container.querySelector('.ui-chat-transcript__spacer')).not.toBeNull();
  });

  it('UIC-CHAT-1.7 takes the scroll mode, presentation, empty state, history and virtualization of the transcript', () => {
    const { container, rerenderWith } = renderChat({
      participants: assistantPeople,
      scrollMode: 'follow',
      hasOlder: true,
      isLoadingOlder: true,
      virtualized: true,
    });
    const transcript = htmlElement(container.querySelector('.ui-chat__transcript'));
    expect(container.querySelector('.ui-chat-transcript__spacer')).toBeNull();
    expect(transcript).toHaveAttribute('data-virtualized', 'true');
    expect(transcript).toHaveAttribute('data-presentation', 'embedded');
    expect(screen.getByRole('progressbar', { name: 'Loading older messages' })).toBeVisible();
    rerenderWith({ presentation: 'framed' });
    expect(transcript).toHaveAttribute('data-presentation', 'framed');
    rerenderWith({ messages: [], emptyState: <p>Ask me anything</p> });
    expect(screen.getByText('Ask me anything')).toBeVisible();
    expect(screen.queryByRole('feed')).not.toBeInTheDocument();
  });

  it('UIC-CHAT-4.1 shows who is typing, also while the assistant thinks', () => {
    const { rerenderWith } = renderChat({ typingIds: ['ana', 'sam'] });
    expect(indicator()).toHaveTextContent('Ana Lopez is typing…');
    expect(indicator()).not.toHaveAttribute('data-variant');
    const thinking = { ...message('r', 'helper'), parts: [], status: 'streaming' as const };
    rerenderWith({ ...assistantChat, messages: [thinking] });
    expect(indicator()).toHaveAttribute('data-empty', 'true');
  });

  it('UIC-CHAT-4.2 shows the assistant thinking inside its reply until the text streams in', () => {
    const thinking: ChatMessageData = { ...message('r', 'helper'), parts: [], status: 'streaming' };
    const { rerenderWith } = renderChat({ ...assistantChat, messages: [thinking] });
    expect(line()).toHaveClass('ui-chat-status-line');
    expect(line()).toHaveTextContent('Thinking…');
    expect(line()?.querySelector('.ui-chat-status-line__spinner')).toBeNull();
    rerenderWith({ ...assistantChat, messages: [thinking], thinkingIcon: true });
    expect(line()?.querySelector('.ui-chat-status-line__spinner')).not.toBeNull();
    const icon = <svg />;
    rerenderWith({
      ...assistantChat,
      messages: [thinking],
      thinkingText: 'Pondering…',
      thinkingIcon: icon,
    });
    expect(line()).toHaveTextContent('Pondering…');
    expect(line()?.querySelector('.ui-chat-status-line__icon svg')).not.toBeNull();
    expect(line()?.querySelector('.ui-chat-status-line__spinner')).toBeNull();
    const writing = { ...thinking, parts: [{ type: 'text' as const, text: 'Two days' }] };
    rerenderWith({ ...assistantChat, messages: [writing], thinkingText: 'Pondering…' });
    expect(line()).toBeNull();
    const searching = { ...writing, statusText: 'Searching trains…' };
    rerenderWith({ ...assistantChat, messages: [searching], thinkingText: 'Pondering…' });
    expect(line()).toHaveTextContent('Searching trains…');
    rerenderWith({ ...assistantChat, messages: [{ ...searching, status: 'complete' }] });
    expect(line()).toBeNull();
  });

  it('UIC-CHAT-4.2 shows thinking until the first content, or writes alongside the text until the end', () => {
    const reasoning = { type: 'reasoning', id: 'why', text: 'Hm', status: 'streaming' } as const;
    const thinking: ChatMessageData = {
      ...message('r', 'helper'),
      parts: [reasoning],
      status: 'streaming',
    };
    const { rerenderWith } = renderChat({
      ...assistantChat,
      messages: [thinking],
      thinkingUntil: 'content',
      expandsActivity: false,
    });
    expect(line()).toBeNull();
    expect(screen.getByRole('button', { name: 'Thinking…' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const writing = { ...thinking, parts: [{ type: 'text' as const, text: 'Two days' }] };
    rerenderWith({ ...assistantChat, messages: [writing], thinkingUntil: 'end' });
    expect(line()).toHaveAttribute('data-activity', 'writing');
    expect(line()?.querySelector('.ui-chat-status-line__text')).toBeNull();
    rerenderWith({
      ...assistantChat,
      messages: [{ ...writing, status: 'complete' }],
      thinkingUntil: 'end',
    });
    expect(line()).toBeNull();
  });

  it('UIC-CHAT-4.2 UIC-CHAT-5.1 shows the streaming reply’s status in the reply and the header', () => {
    const working = { ...awaiting, parts: [], statusText: 'Searching trains…' };
    const { container, rerenderWith } = renderChat({
      ...assistantChat,
      title: 'Trip helper',
      messages: [working],
    });
    expect(article('r1').querySelector('.ui-chat__status')).toHaveTextContent('Searching trains…');
    expect(container.querySelector('.ui-chat-header__status')).toHaveTextContent(
      'Searching trains…',
    );
    rerenderWith({ ...assistantChat, messages: [{ ...working, status: 'complete' }] });
    expect(container.querySelector('.ui-chat__status')).toBeNull();
  });

  it('UIC-CHAT-4.3 shows who read up to each message, the reader left out', () => {
    renderChat({ readPositions: { ana: 'm3', sam: 'm3', ben: 'm2' } });
    expect(within(article('m3')).getByRole('group', { name: 'Seen by Ana Lopez' })).toBeVisible();
    expect(within(article('m2')).getByRole('group', { name: 'Seen by Ben Carter' })).toBeVisible();
  });

  it('UIC-CHAT-5.1 shows the header only with a title, controls or search, with who is typing', () => {
    const { container, rerenderWith } = renderChat({
      typingIds: ['ben'],
      headerActions: <button type="button">Mute</button>,
    });
    const header = htmlElement(container.querySelector('.ui-chat-header'));
    expect(header.querySelector('.ui-chat-header__status')).toHaveTextContent(
      'Ben Carter is typing…',
    );
    expect(within(header).getByRole('button', { name: 'Mute' })).toBeVisible();
    expect(within(header).getAllByRole('img')).toHaveLength(2);
    rerenderWith({});
    expect(container.querySelector('.ui-chat-header')).toBeNull();
  });

  it('UIC-CHAT-5.1 UIC-CHAT-5.4 orders the header buttons and reports each press', async () => {
    const onOpenSettings = vi.fn();
    const onOpenHistory = vi.fn();
    const onNewChat = vi.fn();
    const { container, user, rerenderWith } = renderChat({ onNewChat });
    const actionNames = () =>
      within(htmlElement(container.querySelector('.ui-chat-header__actions')))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent);
    expect(actionNames()).toEqual(['New chat']);
    rerenderWith({
      showSearch: true,
      headerActions: <button type="button">Mute</button>,
      onOpenSettings,
      onOpenHistory,
      onNewChat,
    });
    expect(actionNames()).toEqual([
      'Mute',
      'Search this conversation',
      'AI settings',
      'Chat history',
      'New chat',
    ]);
    await user.click(screen.getByRole('button', { name: 'AI settings' }));
    await user.click(screen.getByRole('button', { name: 'Chat history' }));
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(onOpenHistory).toHaveBeenCalledOnce();
    expect(onNewChat).toHaveBeenCalledOnce();
    expect(container.querySelector('.ui-chat__settings')).toHaveClass('ui-button');
    expect(container.querySelector('.ui-chat__new-chat')).toHaveClass('ui-button');
  });

  it("UIC-CHAT-5.4 runs AI settings from the composer's /settings command and the + menu", async () => {
    const onOpenSettings = vi.fn();
    const onSend = vi.fn();
    const summarize = { id: 'summarize', label: 'summarize' };
    const { user, rerenderWith } = renderChat({
      onSend,
      onOpenSettings,
      commands: [summarize],
      showCommandMenu: true,
    });
    const box = screen.getByRole('textbox', { name: 'Message' });
    await user.click(box);
    await user.keyboard('/sett');
    await screen.findByRole('option', { name: '/settings Open the AI settings' });
    await user.keyboard('{Enter}');
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(box.querySelector('.ui-message-composer__pill')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add and more' }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['/summarize', '/settings Open the AI settings']);
    await user.click(within(menu).getByRole('menuitem', { name: /settings/ }));
    expect(onOpenSettings).toHaveBeenCalledTimes(2);
    rerenderWith({ onSend, commands: [summarize] });
    await user.click(screen.getByRole('textbox', { name: 'Message' }));
    await user.keyboard('/');
    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['/summarize']);
  });

  it('UIC-CHAT-2.1 hands every message menu the icons of its commands', async () => {
    const { user } = renderChat({ messageMenuIcons: { copy: null } });
    await user.pointer({ keys: '[MouseRight]', target: article('m3') });
    const menu = await screen.findByRole('menu', { name: 'Message actions' });
    expect(readMenuIcons(menu)).toMatchObject({ Copy: null });
  });

  it('UIC-CHAT-2.2 copies a message’s text and reports it', async () => {
    const { user, onCopy } = renderChat();
    await user.hover(article('m3'));
    await user.click(within(article('m3')).getByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe('I will bring **snacks**.');
    await waitFor(() => expect(onCopy).toHaveBeenCalledWith('m3'));
  });

  it('UIC-CHAT-2.1 UIC-CHAT-2.2 copies without a listener and allows an explicit opt-out', async () => {
    const { user, rerenderWith } = renderChat({ allowsCopy: true, onCopy: undefined });
    await user.hover(article('m3'));
    await user.click(within(article('m3')).getByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe('I will bring **snacks**.');
    rerenderWith({ allowsCopy: false });
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
    rerenderWith({ onCopy: undefined });
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-1.12 suspends only the transcript and leaves focus in the composer when it resumes', async () => {
    const stop = vi.fn();
    const { user, rerenderWith } = renderChat({
      isTranscriptInert: true,
      transcriptOverlay: (
        <button type="button" onClick={stop}>
          Stop
        </button>
      ),
      headerActions: <button type="button">Settings</button>,
    });
    const overlay = screen.getByRole('button', { name: 'Stop' });
    expect(overlay.closest('.ui-chat__transcript')).toBeInTheDocument();
    expect(overlay.closest('[inert]')).toBeNull();
    const feed = screen.getByRole('feed');
    const settings = screen.getByRole('button', { name: 'Settings' });
    expect(feed.closest('[inert]')).toBeInTheDocument();
    expect(settings.closest('[inert]')).toBeNull();
    await user.click(overlay);
    expect(stop).toHaveBeenCalledOnce();
    const composer = screen.getByRole('textbox');
    expect(composer.closest('[inert]')).toBeNull();
    await user.click(composer);
    rerenderWith({});
    expect(composer).toHaveFocus();
    expect(feed).toBeInTheDocument();
    expect(feed.closest('[inert]')).toBeNull();
  });

  it('UIC-CHAT-2.3 toggles a reaction chip through onReact', async () => {
    const liked = message('l1', 'ana', { reactions: [{ emoji: '👍', people: ['Ben Carter'] }] });
    const { user, onReact } = renderChat({ messages: [liked] });
    await user.click(within(article('l1')).getByRole('button', { name: /👍/ }));
    expect(onReact).toHaveBeenCalledWith('l1', '👍', true);
  });
});
