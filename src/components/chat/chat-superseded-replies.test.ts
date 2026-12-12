import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  push,
  renderController,
  settle,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';

const callA = { type: 'tool-call', id: 'a', name: 'rename_recipe' } as const;
const callB = { type: 'tool-call', id: 'b', name: 'delete_recipe' } as const;
const requestA = { type: 'approval-request', id: 'a', scopeLabel: 'this recipe' } as const;
const requestB = { type: 'approval-request', id: 'b', scopeLabel: 'this recipe' } as const;
const finish = { type: 'finish' } as const;

/** The parts of the message `id`, by id and status. */
function statuses(messages: readonly { id: string; parts: readonly object[] }[], id?: string) {
  const message = messages.find((entry) => entry.id === id);
  return message?.parts.map((part) =>
    'status' in part && 'id' in part ? [part.id, part.status] : undefined,
  );
}

describe('useChatController superseded replies', () => {
  it('UIC-CHAT-13.4 cancels an approved call when a sent message supersedes its reply', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    const replyId = result.current.messages[1]?.id;
    await push(at(), callA, requestA, callB, requestB, finish);
    act(() => result.current.props.onApprove(target('a')));
    expect(statuses(result.current.messages, replyId)).toEqual([
      ['a', 'running'],
      ['b', 'approval-requested'],
    ]);
    act(() => result.current.send({ text: 'Never mind, list them instead' }));
    await push(at(), { type: 'text-delta', text: 'Here they are.' }, finish);
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.isPending).toBe(false);
    expect(statuses(result.current.messages, replyId)).toEqual([
      ['a', 'cancelled'],
      ['b', 'denied'],
    ]);
  });

  it('UIC-CHAT-13.4 cancels a call approved during the reply once a queued message supersedes it', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    const replyId = result.current.messages[1]?.id;
    await push(at(), callA, requestA);
    act(() => result.current.props.onApprove(target('a')));
    act(() => result.current.send({ text: 'Also sort them' }));
    await push(at(), finish);
    expect(send).toHaveBeenCalledTimes(2);
    expect(statuses(result.current.messages, replyId)).toEqual([['a', 'cancelled']]);
  });

  it('UIC-CHAT-12.5 holds the queue while the finished reply waits for an approval', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    const replyId = result.current.messages[1]?.id;
    act(() => result.current.send({ text: 'Also sort them' }));
    await push(at(), callA, requestA, finish);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.queue).toMatchObject([{ text: 'Also sort them' }]);
    expect(statuses(result.current.messages, replyId)).toEqual([['a', 'approval-requested']]);
    act(() => result.current.props.onApprove(target('a')));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.id).toBe(replyId);
    await push(at(), { type: 'tool-result', id: 'a', result: 'Renamed' }, finish);
    expect(send).toHaveBeenCalledTimes(3);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Also sort them' }]);
    expect(result.current.queue).toEqual([]);
  });

  it('UIC-CHAT-12.5 holds the queue while the finished reply waits for a question', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    act(() => result.current.send({ text: 'And dessert' }));
    const question = {
      type: 'question',
      id: 'q',
      questions: [
        {
          id: 'size',
          question: 'How many?',
          selectionMode: 'single',
          options: [{ id: 'two', label: 'Two' }],
        },
      ],
    } as const;
    await push(at(), question, finish);
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.props.onDismissQuestion(target('q')));
    expect(send).toHaveBeenCalledTimes(2);
    await push(at(), finish);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('UIC-CHAT-12.5 UIC-CHAT-13.4 sends the held queue when the reader sends instead of answering', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    act(() => result.current.send({ text: 'Also sort them' }));
    await push(at(), callA, requestA, finish);
    act(() => result.current.send({ text: 'Skip that' }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Also sort them' }]);
    expect(result.current.queue).toMatchObject([{ text: 'Skip that' }]);
    expect(statuses(result.current.messages, result.current.messages[1]?.id)).toEqual([
      ['a', 'denied'],
    ]);
  });

  it('UIC-CHAT-12.5 queues a quoted message with its quote', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    const quoted = result.current.messages[0]?.id;
    act(() => result.current.send({ text: 'About that', replyTo: quoted }));
    expect(result.current.queue).toMatchObject([{ text: 'About that', replyTo: quoted }]);
    await push(at(), finish);
    expect(at().messages.at(-1)).toMatchObject({ replyTo: quoted });
  });
});

describe('useChatController reply found by id', () => {
  const notice = textMessage('notice', 'system', 'Ben joined the conversation.');

  it('UIC-CHAT-12.4 UIC-CHAT-15.3 retries a failed reply that is no longer last', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Soak the beans?' }));
    const failedId = result.current.messages[1]?.id;
    await push(at(), { type: 'error', message: 'Unavailable' });
    act(() => result.current.updateMessages((messages) => [...messages, notice]));
    act(() => result.current.props.onRetry(failedId ?? ''));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.map((message) => message.id)).toEqual([result.current.messages[0]?.id]);
    const ids = result.current.messages.map((message) => message.id);
    expect(ids).toHaveLength(3);
    expect(ids[2]).toBe('notice');
    expect(ids).not.toContain(failedId);
    expect(result.current.messages[1]?.status).toBe('streaming');
  });

  it('UIC-CHAT-12.1 reads the status of the running reply when a message follows it', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Find recipes' }));
    await push(at(), { type: 'status', text: 'Searching recipes…' });
    act(() => result.current.updateMessages((messages) => [...messages, notice]));
    expect(result.current.statusText).toBe('Searching recipes…');
  });

  it('UIC-CHAT-13.2 continues the reply in place when the host added a message after it', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    const replyId = result.current.messages[1]?.id;
    await push(at(), callA, requestA, finish);
    act(() => result.current.updateMessages((messages) => [...messages, notice]));
    act(() => result.current.props.onApprove(target('a')));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.map((message) => message.id)).toEqual([
      result.current.messages[0]?.id,
      replyId,
    ]);
    await push(at(), { type: 'tool-result', id: 'a', result: 'Renamed' }, finish);
    expect(result.current.messages.map((message) => message.id)).toEqual([
      result.current.messages[0]?.id,
      replyId,
      'notice',
    ]);
    expect(statuses(result.current.messages, replyId)).toEqual([['a', 'succeeded']]);
  });

  it('UIC-CHAT-13.4 dismisses what the reply waits for when a message follows it', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Tidy the recipes' }));
    const replyId = result.current.messages[1]?.id;
    await push(at(), callA, requestA, finish);
    act(() => result.current.updateMessages((messages) => [...messages, notice]));
    act(() => result.current.send({ text: 'Skip that' }));
    await settle();
    expect(statuses(result.current.messages, replyId)).toEqual([['a', 'denied']]);
  });
});
