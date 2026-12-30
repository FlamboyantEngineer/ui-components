import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { article, assistantPeople, message, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const reply = message('r1', 'helper', {
  createdAt: '2026-04-20T10:01:00',
  parts: [
    { type: 'reasoning', id: 'think', text: 'Checking the cafes.', status: 'complete' },
    {
      type: 'tool-call',
      id: 'book',
      name: 'book_table',
      label: 'Book a table',
      status: 'approval-requested',
    },
    { type: 'text', text: 'The lakeside cafe has a table at noon.' },
  ],
});

const chat = {
  messages: [message('q1', 'sam', { text: 'Lunch?' }), reply],
  participants: assistantPeople,
  currentUserId: 'sam',
};

const header = () => document.querySelector('.ui-chat-header');
const toolGroupLabels = () => ({ running: 'Inspecting…', complete: 'Inspected' });

describe('Chat presets', () => {
  it('UIC-CHAT-1.11 draws a standard chat without the controls and parts that drive an assistant', () => {
    const onStop = vi.fn();
    const onApprove = vi.fn();
    const onFeedback = vi.fn();
    const { rerenderWith } = renderChat({
      ...chat,
      isPending: true,
      onStop,
      onApprove,
      onFeedback,
    });
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(article('r1').querySelector('.ui-chat-tool-call')).not.toBeNull();
    expect(article('r1').querySelector('.ui-chat-reasoning')).not.toBeNull();

    rerenderWith({ ...chat, preset: 'standard', isPending: true, onStop, onApprove, onFeedback });
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Good response' })).not.toBeInTheDocument();
    expect(article('r1').querySelector('.ui-chat-tool-call')).toBeNull();
    expect(article('r1').querySelector('.ui-chat-reasoning')).toBeNull();
    expect(article('r1')).toHaveTextContent('The lakeside cafe has a table at noon.');
    // A chat between people: avatars stay, and the composer offers emoji.
    expect(article('r1').querySelector('.ui-chat-message__avatar')).not.toBeNull();
    expect(screen.getByRole('button', { name: /emoji/i })).toBeInTheDocument();
  });

  it('UIC-CHAT-1.11 UIC-CHAT-47.3 leaves the mark of a compaction out of a standard chat', () => {
    const compacted = message('r2', 'helper', {
      createdAt: '2026-04-20T10:02:00',
      parts: [
        { type: 'compaction', id: 'c1', status: 'complete' },
        { type: 'text', text: 'Where were we?' },
      ],
    });
    const messages = [...chat.messages, compacted];
    const { rerenderWith } = renderChat({ ...chat, messages });
    expect(article('r2').querySelector('.ui-chat-compaction')).not.toBeNull();
    rerenderWith({ ...chat, messages, preset: 'standard' });
    expect(article('r2').querySelector('.ui-chat-compaction')).toBeNull();
    expect(article('r2')).toHaveTextContent('Where were we?');
  });

  it('UIC-CHAT-1.11 draws an assistant chat without avatars or names, in its messages or header, unless the host shows them', () => {
    const { rerenderWith } = renderChat({ ...chat, preset: 'assistant', title: 'Lunch' });
    for (const id of ['q1', 'r1']) {
      expect(article(id).querySelector('.ui-chat-message__avatar')).toBeNull();
      expect(article(id)).toHaveAttribute('data-avatar-hidden');
      expect(article(id).querySelector('.ui-chat-message__author')).toBeNull();
    }
    expect(article('r1').querySelector('.ui-chat-tool-call')).not.toBeNull();
    expect(header()?.querySelector('.ui-avatar')).toBeNull();
    rerenderWith({
      ...chat,
      preset: 'assistant',
      title: 'Lunch',
      showAvatars: true,
      showAuthorNames: true,
      showHeaderIdentity: true,
    });
    expect(article('r1').querySelector('.ui-chat-message__avatar')).not.toBeNull();
    expect(article('r1').querySelector('.ui-chat-message__author')).not.toBeNull();
    expect(header()?.querySelector('.ui-avatar')).not.toBeNull();
  });

  it('UIC-CHAT-1.11 UIC-CHAT-1.8 insets every message in a standard chat and widens the replies in an assistant chat', () => {
    const { rerenderWith } = renderChat({ ...chat, preset: 'standard', receivedVariant: 'plain' });
    expect(article('q1')).toHaveAttribute('data-width', 'inset');
    expect(article('r1')).toHaveAttribute('data-width', 'inset');
    rerenderWith({ ...chat, preset: 'assistant' });
    expect(article('q1')).toHaveAttribute('data-width', 'inset');
    expect(article('r1')).toHaveAttribute('data-width', 'full');
    rerenderWith({ ...chat, preset: 'assistant', sentWidth: 'full', receivedWidth: 'inset' });
    expect(article('q1')).toHaveAttribute('data-width', 'full');
    expect(article('r1')).toHaveAttribute('data-width', 'inset');
  });

  it('UIC-CHAT-1.11 UIC-CHAT-4.2 sums up an assistant chat’s thinking: a Thinking line until content, activity closed', () => {
    const working = message('r2', 'helper', {
      createdAt: '2026-04-20T10:02:00',
      status: 'streaming',
      parts: [{ type: 'reasoning', id: 'why', text: 'Checking.', status: 'streaming' }],
    });
    const thinking = message('r3', 'helper', {
      createdAt: '2026-04-20T10:03:00',
      status: 'streaming',
      parts: [],
    });
    const { rerenderWith } = renderChat({
      ...chat,
      messages: [...chat.messages, working],
      preset: 'assistant',
    });
    expect(article('r2').querySelector('.ui-chat__status')).toBeNull();
    expect(
      within(article('r2')).getByRole('button', { name: /Checking|Thinking/ }),
    ).toHaveAttribute('aria-expanded', 'false');
    rerenderWith({ ...chat, messages: [...chat.messages, thinking], preset: 'assistant' });
    expect(article('r3').querySelector('.ui-chat__status')).not.toBeNull();
    rerenderWith({
      ...chat,
      messages: [...chat.messages, working],
      preset: 'assistant',
      expandsActivity: true,
      thinkingUntil: 'end',
    });
    expect(
      within(article('r2')).getByRole('button', { name: /Checking|Thinking/ }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(article('r2').querySelector('.ui-chat__status')).not.toBeNull();
  });

  it('UIC-CHAT-1.11 UIC-CHAT-3.6 UIC-CHAT-3.14 gives an assistant chat the command menu, the sending options and the model picker', async () => {
    const extras = {
      commands: [{ id: 'plan', label: 'plan', description: 'Make a plan' }],
      modelPicker: { models: [{ id: 'fast', label: 'Fast' }] },
    };
    const { user, onSend, rerenderWith } = renderChat({ ...chat, ...extras, preset: 'assistant' });
    expect(screen.getByRole('button', { name: /^Model: Fast/ })).toHaveAttribute(
      'data-menu-style',
      'submenus',
    );
    await user.click(screen.getByRole('button', { name: 'Add and more' }));
    const menu = await screen.findByRole('menu', { name: 'Add and more' });
    expect(within(menu).getByRole('group', { name: 'Commands' })).toBeInTheDocument();
    expect(within(menu).getByRole('group', { name: 'Sending' })).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: /^\/plan/ }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
    await user.keyboard('the day{Enter}');
    expect(onSend).toHaveBeenCalledWith(
      expect.objectContaining({
        tokens: [expect.objectContaining({ kind: 'command', id: 'plan' })],
      }),
    );
    rerenderWith({
      ...chat,
      ...extras,
      modelPicker: { ...extras.modelPicker, menuStyle: 'sections' },
      preset: 'assistant',
    });
    expect(screen.getByRole('button', { name: /^Model: Fast/ })).toHaveAttribute(
      'data-menu-style',
      'sections',
    );
    rerenderWith({ ...chat, ...extras, preset: 'standard' });
    expect(screen.queryByRole('button', { name: /^Model:/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add and more' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-1.11 draws an assistant chat with plain replies and the reader’s messages in bubbles', () => {
    const { rerenderWith } = renderChat({ ...chat, preset: 'assistant' });
    expect(article('q1')).toHaveAttribute('data-variant', 'bubble');
    expect(article('r1')).toHaveAttribute('data-variant', 'plain');
    rerenderWith({ ...chat, preset: 'assistant', receivedVariant: 'bubble' });
    expect(article('r1')).toHaveAttribute('data-variant', 'bubble');
    rerenderWith({ ...chat, preset: 'standard' });
    expect(article('r1')).toHaveAttribute('data-variant', 'bubble');
  });

  it('UIC-CHAT-1.11 UIC-CHAT-29.5 UIC-CHAT-4.2 labels an assistant chat’s inspection group without a second status line', () => {
    const search = {
      type: 'tool-call',
      id: 'look',
      name: 'search_menus',
      label: 'Search menus',
      kind: 'search',
      status: 'running',
    } as const;
    const inspecting = message('r2', 'helper', {
      status: 'streaming',
      statusText: 'Looking around…',
      parts: [{ type: 'text', text: 'Let me check.' }, search],
    });
    const { rerenderWith } = renderChat({
      ...chat,
      messages: [...chat.messages, inspecting],
      preset: 'assistant',
      toolGroupLabels,
    });
    expect(within(article('r2')).getByRole('button', { name: 'Inspecting…' })).toBeInTheDocument();
    expect(article('r2').querySelector('.ui-chat__status')).toBeNull();
    const inspected = message('r2', 'helper', {
      parts: [
        { type: 'text', text: 'Let me check.' },
        { ...search, status: 'succeeded' },
        { type: 'text', text: 'The cafe opens at noon.' },
      ],
    });
    rerenderWith({
      ...chat,
      messages: [...chat.messages, inspected],
      preset: 'assistant',
      toolGroupLabels,
    });
    expect(within(article('r2')).getByRole('button', { name: 'Inspected' })).toBeInTheDocument();
    expect(article('r2').querySelectorAll('.ui-chat-steps')).toHaveLength(1);
  });

  it('UIC-CHAT-1.11 leaves out a finished message that held only assistant work', () => {
    const work = [{ type: 'tool-call', id: 'look', name: 'look_up', status: 'succeeded' }] as const;
    renderChat({
      ...chat,
      preset: 'standard',
      messages: [
        message('q1', 'sam', { text: 'Lunch?' }),
        message('done', 'helper', { parts: work }),
        message('failed', 'helper', { parts: work, status: 'error', error: 'No answer.' }),
        message('running', 'helper', { parts: work, status: 'streaming' }),
      ],
    });
    const shown = [...document.querySelectorAll('.ui-chat-message')];
    expect(shown.map((element) => element.getAttribute('data-message-id') ?? element.id)).toEqual([
      'q1',
      'failed',
      'running',
    ]);
    expect(article('failed')).toHaveTextContent('No answer.');
    expect(article('running')).toBeInTheDocument();
  });

  it('UIC-CHAT-1.11 tells a host command with the id settings from the built-in one', async () => {
    const { user } = renderChat({
      ...chat,
      preset: 'assistant',
      onOpenSettings: vi.fn(),
      commands: [{ id: 'settings', label: 'preferences', description: 'Your preferences' }],
    });
    await user.click(screen.getByRole('textbox', { name: 'Message' }));
    await user.keyboard('/');
    const own = await screen.findByRole('option', { name: /preferences/ });
    const builtIn = screen.getByRole('option', { name: /\/?settings/ });
    expect(own.id).not.toBe(builtIn.id);
  });
});
