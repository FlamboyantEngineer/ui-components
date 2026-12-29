import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { push, renderController } from '../../../test/chat-controller-fixtures.js';
import {
  article,
  assistantPeople,
  message,
  people,
  renderChat,
} from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatMessageData, ChatPart } from './chat-parts.js';

installEditorDom();

const update = (id: string, text: string): ChatPart => ({
  type: 'text',
  id,
  text,
  isUpdate: true,
});

const call = (id: string): ChatPart => ({
  type: 'tool-call',
  id,
  name: 'search_notes',
  label: 'Search the notes',
  status: 'succeeded',
});

const reply = message('r1', 'helper', {
  createdAt: '2026-04-20T10:01:00',
  parts: [
    update('u1', 'Reading the trail notes.'),
    call('c1'),
    update('u2', 'Checking the climb.'),
    call('c2'),
    { type: 'text', text: 'Take the coast path.' },
  ],
});

const chat = {
  messages: [message('q1', 'sam', { text: 'Which path?' }), reply],
  participants: assistantPeople,
  currentUserId: 'sam',
};

const groups = () => article('r1').querySelectorAll('.ui-chat-steps');

describe('Chat updates', () => {
  it('UIC-CHAT-1.13 shows the updates by default and leaves them out in place with showUpdates false', () => {
    const { rerenderWith } = renderChat(chat);
    expect(article('r1')).toHaveTextContent('Reading the trail notes.');
    expect(article('r1')).toHaveTextContent('Checking the climb.');
    expect(groups()).toHaveLength(2);

    rerenderWith({ ...chat, showUpdates: false });
    expect(article('r1')).not.toHaveTextContent('Reading the trail notes.');
    expect(article('r1')).not.toHaveTextContent('Checking the climb.');
    expect(article('r1')).toHaveTextContent('Take the coast path.');
    // The calls around a left-out update fold into one group.
    expect(groups()).toHaveLength(1);

    rerenderWith(chat);
    const text = requireDefined(article('r1').textContent);
    expect(text.indexOf('Reading the trail notes.')).toBeLessThan(
      text.indexOf('Checking the climb.'),
    );
    expect(text.indexOf('Checking the climb.')).toBeLessThan(text.indexOf('Take the coast path.'));
  });

  it('UIC-CHAT-1.13 copies and searches only what the chat shows', async () => {
    const { user } = renderChat({ ...chat, showUpdates: false, showSearch: true });
    await user.click(within(article('r1')).getByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe('Take the coast path.');
    await user.click(screen.getByRole('button', { name: 'Search this conversation' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search this conversation' }), 'climb');
    expect(article('r1')).not.toHaveAttribute('data-highlighted');
    await user.clear(screen.getByRole('searchbox', { name: 'Search this conversation' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search this conversation' }), 'coast');
    expect(article('r1')).toHaveAttribute('data-highlighted', 'true');
  });

  it('UIC-CHAT-1.11 UIC-CHAT-1.13 leaves out a message of assistant work whose updates are left out, in a chat between people', () => {
    const work: ChatMessageData = message('w1', 'ana', {
      parts: [update('u1', 'Looking through the notes.'), call('c1')],
    });
    const messages = [work, message('m1', 'ben', { text: 'Hello' })];
    const { rerenderWith } = renderChat({ messages, participants: people, preset: 'standard' });
    expect(article('w1')).toHaveTextContent('Looking through the notes.');
    rerenderWith({ messages, participants: people, preset: 'standard', showUpdates: false });
    expect(document.querySelector('[data-message-id="w1"]')).toBeNull();
    expect(article('m1')).toBeInTheDocument();
  });
});

describe('useChatController updates', () => {
  it('UIC-CHAT-12.11 passes showUpdates to the chat and keeps the updates in the conversation', async () => {
    const { result, at, rerender } = renderController();
    expect(result.current.props.showUpdates).toBe(true);
    act(() => result.current.send({ text: 'Which path?' }));
    await push(
      at(),
      { type: 'update-delta', id: 'u1', text: 'Reading ' },
      { type: 'update-delta', id: 'u1', text: 'the notes.' },
      { type: 'text-delta', text: 'The coast.' },
    );
    rerender({ showUpdates: false });

    expect(result.current.props.showUpdates).toBe(false);
    expect(result.current.messages[1]?.parts).toMatchObject([
      { type: 'text', id: 'u1', text: 'Reading the notes.', isUpdate: true, status: 'complete' },
      { type: 'text', text: 'The coast.', status: 'streaming' },
    ]);
  });

  it('UIC-CHAT-12.11 goes on with an update in its reply after a steer', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Compare the paths' }));
    at().context.onSteer(() => {});
    await push(at(), { type: 'update-delta', id: 'u1', text: 'Reading ' });
    act(() => result.current.sendNow({ text: 'Skip the ridge' }));
    await push(
      at(),
      { type: 'update-delta', id: 'u1', text: 'the notes.' },
      { type: 'update-delta', id: 'u2', text: 'Skipping it.' },
    );
    const [, first, , second] = result.current.messages;
    expect(first?.parts).toMatchObject([{ id: 'u1', text: 'Reading the notes.' }]);
    expect(second?.parts).toMatchObject([{ id: 'u2', text: 'Skipping it.' }]);
  });
});
