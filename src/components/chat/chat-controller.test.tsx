import { act, render, renderHook, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  push,
  renderController,
  settle,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { requireDefined } from '../../utils/require-defined.js';
import { ChatMessage, ChatTranscript } from '../chat-transcript/chat-transcript.js';
import {
  type ChatSendFunction,
  type ChatStreamEvent,
  type ChatUploadFunction,
  useChatController,
} from './chat-controller.js';
import { ChatToolCall } from './chat-tool-call.js';

const silent: ChatSendFunction = () => {
  // oxlint-disable-next-line quality/no-known-value-widening -- the sender throws a value that is not an Error on purpose
  const thrown: unknown = 'nope';
  throw thrown;
};

const failing: ChatSendFunction = async function* () {
  yield { type: 'text-delta', text: 'Sure' };
  throw new Error('Network down.');
};

describe('useChatController runs', () => {
  it('UIC-CHAT-12.5 admits pending follow-ups directly to the queue without a transient transcript message', () => {
    const { result } = renderController();
    act(() => result.current.send({ text: 'First' }));
    const messages = result.current.messages;
    act(() => result.current.send({ text: 'Queued only' }));
    expect(result.current.messages).toBe(messages);
    expect(result.current.queue).toMatchObject([{ text: 'Queued only' }]);
  });

  it('UIC-CHAT-12.9 steers with a quoted instruction and its tokens exactly once', () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    at().context.onSteer(() => {});
    const id = result.current.messages[0]?.id;
    const tokens = [{ start: 0, end: 4, kind: 'mention', id: 'ana', label: '@Ana' }] as const;
    act(() => result.current.sendNow({ text: '@Ana check', tokens, replyTo: id }));
    const sent = result.current.messages.filter((message) => message.replyTo === id);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.parts).toEqual([{ type: 'text', text: '@Ana check', tokens }]);
    expect(result.current.queue).toEqual([]);
  });
  it('UIC-CHAT-12.1 sends the reader message and streams the reply into it', async () => {
    const { result, at, send } = renderController();
    const tokens = [{ start: 0, end: 5, kind: 'mention', id: 'ben', label: 'Ben' }] as const;
    act(() => result.current.send({ text: '@Ben soak the beans?', tokens }));
    expect(result.current.isPending).toBe(true);
    const [sent, reply] = result.current.messages;
    expect(sent).toMatchObject({
      authorId: 'ana',
      parts: [{ type: 'text', text: '@Ben soak the beans?', tokens }],
    });
    expect(reply).toMatchObject({ authorId: 'helper', parts: [], status: 'streaming' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(at().messages).toEqual([sent]);
    expect(at().context.signal.aborted).toBe(false);

    await push(
      at(),
      { type: 'text-delta', text: 'Yes, ' },
      { type: 'text-delta', text: 'overnight.' },
    );
    expect(result.current.messages[1]?.parts).toEqual([
      { type: 'text', text: 'Yes, overnight.', status: 'streaming' },
    ]);
    await push(at(), { type: 'finish' });
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages[1]).toMatchObject({
      status: 'complete',
      parts: [{ type: 'text', text: 'Yes, overnight.', status: 'complete' }],
    });
  });

  it('UIC-CHAT-12.1 completes a reply whose stream ends without finish and ignores blank text', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: '   ' }));
    expect(send).not.toHaveBeenCalled();
    act(() => result.current.send({ text: 'Hello' }));
    at().end();
    await settle();
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages[1]?.status).toBe('complete');
  });

  it('UIC-CHAT-12.1 sends a blank message the composer lets through, and one sent with allowsEmpty', async () => {
    const { result, at, send } = renderController();
    // The chat's composer sends a blank message only with allowsEmptySubmit: the controller takes it.
    act(() => result.current.props.composer.onSend({ text: '' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages[0]).toMatchObject({ authorId: 'ana', parts: [] });
    at().end();
    await settle();
    act(() => result.current.send({ text: '' }, { allowsEmpty: true }));
    expect(send).toHaveBeenCalledTimes(2);
    at().end();
    await settle();
  });

  it.each(['resolves', 'throws'])(
    'UIC-CHAT-12.1 completes the reply at finish while the stream cleanup %s later',
    async (cleanupOutcome) => {
      const cleanup = deferred();
      const finished: string[] = [];
      // A stream whose cleanup (`return`, as a generator's finally runs it) takes time, then
      // settles or fails.
      const send: ChatSendFunction = () => {
        const events: ChatStreamEvent[] = [
          { type: 'text-delta', text: 'Complete.' },
          { type: 'finish' },
        ];
        return {
          [Symbol.asyncIterator]: () => ({
            next: () => {
              const value = events.shift();
              return Promise.resolve(
                value ? { value, done: false as const } : { value: undefined, done: true as const },
              );
            },
            return: async () => {
              await cleanup.promise;
              finished.push('cleaned up');
              if (cleanupOutcome === 'throws') throw new Error('Cleanup failed');
              return { value: undefined, done: true as const };
            },
          }),
        };
      };
      const { result } = renderController({ send });
      act(() => result.current.send({ text: 'Plan dinner' }));
      await settle();
      // The cleanup is still running, and the reply is already complete.
      expect(finished).toEqual([]);
      expect(result.current.isPending).toBe(false);
      expect(result.current.messages[1]).toMatchObject({
        status: 'complete',
        parts: [{ type: 'text', text: 'Complete.', status: 'complete' }],
      });
      // A message sent now starts a new reply at once.
      act(() => result.current.send({ text: 'And dessert?' }));
      expect(result.current.isPending).toBe(true);
      cleanup.resolve();
      await settle();
      // Both replies' cleanups ran; a failed one turned neither reply into an error.
      expect(finished).toEqual(['cleaned up', 'cleaned up']);
      for (const index of [1, 3]) {
        expect(result.current.messages[index]).toMatchObject({ status: 'complete' });
        expect(result.current.messages[index]).not.toHaveProperty('error');
      }
      expect(result.current.isPending).toBe(false);
    },
  );

  it('UIC-CHAT-12.2 shows the status line while the reply runs', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(at(), { type: 'status', text: 'Searching recipes…' });
    expect(result.current.statusText).toBe('Searching recipes…');
    expect(result.current.messages[1]?.statusText).toBe('Searching recipes…');
    await push(at(), { type: 'finish' });
    expect(result.current.statusText).toBeUndefined();
    expect(result.current.messages[1]?.statusText).toBeUndefined();
  });

  it('UIC-CHAT-12.3 stops the reply, keeping its partial text', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(
      at(),
      { type: 'text-delta', text: 'First, soak' },
      { type: 'tool-call', id: 'call-1', name: 'search_recipes' },
    );
    const stream = at();
    act(() => result.current.stop());
    expect(stream.context.signal.aborted).toBe(true);
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages[1]).toMatchObject({
      status: 'cancelled',
      parts: [
        { type: 'text', text: 'First, soak', status: 'complete' },
        { type: 'tool-call', status: 'cancelled' },
      ],
    });
    stream.push({ type: 'text-delta', text: ' the beans.' });
    await settle();
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ text: 'First, soak' });
  });

  it('UIC-CHAT-12.4 marks the reply failed with the error event message', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(at(), { type: 'text-delta', text: 'Sure' }, { type: 'error', message: 'Busy.' });
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages[1]).toMatchObject({ status: 'error', error: 'Busy.' });
  });

  it('UIC-CHAT-12.4 marks the reply failed when send throws', async () => {
    const { result } = renderController({ send: failing });
    act(() => result.current.send({ text: 'Plan dinner' }));
    await settle();
    expect(result.current.messages[1]).toMatchObject({ status: 'error', error: 'Network down.' });
    const view = renderController({ send: silent });
    act(() => view.result.current.send({ text: 'Plan dinner' }));
    await settle();
    expect(view.result.current.messages[1]).toMatchObject({
      status: 'error',
      error: 'The reply could not be finished.',
    });
  });

  it('UIC-CHAT-12.4 retries the failed turn with a fresh reply', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(at(), { type: 'error', message: 'Busy.' });
    const failedId = result.current.messages[1]?.id ?? '';
    act(() => result.current.props.onRetry('another-message'));
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.props.onRetry(failedId));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages).toEqual(result.current.messages.slice(0, 1));
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1]).toMatchObject({ parts: [], status: 'streaming' });
    expect(result.current.messages[1]?.id).not.toBe(failedId);
    await push(at(), { type: 'text-delta', text: 'Done' }, { type: 'finish' });
    expect(result.current.messages[1]).toMatchObject({ status: 'complete' });
    act(() => result.current.retry());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('UIC-CHAT-12.5 queues messages sent during a run and sends them in order', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: 'Third' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second', 'Third']);
    expect(result.current.props.composer.queue).toBe(result.current.queue);

    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Second' }]);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Third']);
    await push(at(), { type: 'finish' });
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Third' }]);
    expect(result.current.queue).toEqual([]);
  });

  it('UIC-CHAT-12.5 lets the queue change and holds it after a stop', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: 'Third' }));
    const [second, third] = result.current.queue;
    act(() =>
      result.current.props.composer.onQueueChange([
        { ...requireDefined(third), text: 'Third, edited' },
        requireDefined(second),
      ]),
    );
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Third, edited', 'Second']);
    act(() => result.current.stop());
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.send({ text: 'Fourth' }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Third, edited' }]);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second', 'Fourth']);
  });

  it('UIC-CHAT-12.9 sends a message now first in the queue, without stopping a reply that takes no steers', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.sendNow({ text: 'Now' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(at().context.signal.aborted).toBe(false);
    expect(result.current.messages.map((message) => message.status)).toEqual([
      undefined,
      'streaming',
    ]);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Now', 'Second']);
    expect(result.current.queue.map((entry) => entry.isSteer)).toEqual([true, undefined]);
    await push(at(), { type: 'text-delta', text: 'Done' }, { type: 'finish' });
    expect(result.current.messages[1]?.status).toBe('complete');
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Now' }]);
    await push(at(), { type: 'finish' });
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Second' }]);
    await push(at(), { type: 'finish' });
    act(() => result.current.sendNow({ text: '   ' }));
    expect(send).toHaveBeenCalledTimes(3);
    act(() => result.current.sendNow({ text: 'Idle' }));
    expect(send).toHaveBeenCalledTimes(4);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Idle' }]);
  });

  it('UIC-CHAT-12.9 steers with a queued message first in the queue, without stopping the reply', async () => {
    const { result, at, send } = renderController();
    const ana = { start: 0, end: 4, kind: 'mention', id: 'ana', label: '@Ana' } as const;
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: '@Ana third', tokens: [ana] }));
    const third = requireDefined(result.current.queue[1]);
    act(() => result.current.props.composer.onSteer(third.id));
    expect(send).toHaveBeenCalledTimes(1);
    expect(at().context.signal.aborted).toBe(false);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['@Ana third', 'Second']);
    expect(result.current.queue.map((entry) => entry.isSteer)).toEqual([true, undefined]);
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([
      { type: 'text', text: '@Ana third', tokens: [ana] },
    ]);
    expect(at().messages.at(-1)?.isSteer).toBeUndefined();
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second']);
  });

  it('UIC-CHAT-12.9 inserts a steer into a reply that takes steers, which runs on after it', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    const steers: string[] = [];
    at().context.onSteer((message) => {
      steers.push(message.parts.map((part) => (part.type === 'text' ? part.text : '')).join(''));
    });
    await push(
      at(),
      { type: 'text-delta', text: 'Looking' },
      { type: 'tool-call', id: 'c1', name: 'search' },
    );
    act(() => result.current.send({ text: 'Also check tomorrow' }));
    act(() => result.current.steer(requireDefined(result.current.queue[0]).id));
    expect(send).toHaveBeenCalledTimes(1);
    expect(at().context.signal.aborted).toBe(false);
    expect(result.current.isPending).toBe(true);
    expect(result.current.queue).toEqual([]);
    expect(steers).toEqual(['Also check tomorrow']);
    expect(result.current.messages.map((message) => [message.authorId, message.status])).toEqual([
      ['ana', undefined],
      ['helper', 'complete'],
      ['ana', undefined],
      ['helper', 'streaming'],
    ]);
    expect(result.current.messages[2]).toMatchObject({
      isSteer: true,
      parts: [{ type: 'text', text: 'Also check tomorrow' }],
    });
    expect(result.current.messages[1]?.parts[1]).toMatchObject({ id: 'c1', status: 'running' });
    // The call's result lands in the reply that started it; new text in the new reply.
    await push(
      at(),
      { type: 'tool-result', id: 'c1', result: 'Sunny' },
      { type: 'text-delta', text: 'Tomorrow too' },
    );
    expect(result.current.messages[1]?.parts).toMatchObject([
      { type: 'text', text: 'Looking' },
      { id: 'c1', status: 'succeeded' },
    ]);
    expect(result.current.messages[3]?.parts).toMatchObject([
      { type: 'text', text: 'Tomorrow too' },
    ]);
    act(() => result.current.sendNow({ text: 'And Sunday' }));
    expect(steers).toEqual(['Also check tomorrow', 'And Sunday']);
    await push(at(), { type: 'text-delta', text: 'Sunday as well' }, { type: 'finish' });
    expect(result.current.messages).toHaveLength(6);
    expect(result.current.messages[5]?.parts).toMatchObject([
      { type: 'text', text: 'Sunday as well' },
    ]);
    expect(
      result.current.messages
        .filter((message) => message.authorId === 'helper')
        .map((message) => message.status),
    ).toEqual(['complete', 'complete', 'complete']);
    expect(result.current.isPending).toBe(false);
    act(() => result.current.send({ text: 'Thanks' }));
    expect(at().messages).toHaveLength(7);
  });

  it('UIC-CHAT-12.9 shows a stop after a steer on the current reply', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    at().context.onSteer(() => {});
    await push(at(), { type: 'tool-call', id: 'c1', name: 'search' });
    act(() => result.current.sendNow({ text: 'Steer' }));
    act(() => result.current.stop());
    expect(at().context.signal.aborted).toBe(true);
    expect(result.current.messages[1]).toMatchObject({
      status: 'complete',
      parts: [{ id: 'c1', status: 'cancelled' }],
    });
    expect(result.current.messages[3]?.status).toBe('cancelled');
  });

  it('UIC-CHAT-12.9 resolves an awaited approval asked before a steer', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    at().context.onSteer(() => {});
    const decision = at().context.waitFor('c1');
    await push(
      at(),
      { type: 'tool-call', id: 'c1', name: 'deploy' },
      { type: 'approval-request', id: 'c1', await: true },
    );
    act(() => result.current.sendNow({ text: 'Steer' }));
    const earlier = requireDefined(result.current.messages[1]);
    act(() => result.current.props.onApprove({ messageId: earlier.id, partId: 'c1' }));
    await expect(decision).resolves.toMatchObject({ type: 'approval', decision: 'approved' });
    expect(result.current.isPending).toBe(true);
  });

  it('UIC-CHAT-12.9 takes no steers once the handler is taken back', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    const release = at().context.onSteer(() => {});
    release();
    act(() => result.current.sendNow({ text: 'Later' }));
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Later']);
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('UIC-CHAT-12.5 holds a queued message while the reader edits it, then sends its saved text', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: 'Third' }));
    const second = requireDefined(result.current.queue[0]);
    const third = requireDefined(result.current.queue[1]);
    act(() => result.current.props.composer.onQueuedEditChange(second.id));
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.steer(second.id));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second', 'Third']);
    act(() => result.current.steer(third.id));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Third' }]);
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(2);
    act(() => result.current.props.composer.onQueueChange([{ ...second, text: 'Second, edited' }]));
    act(() => result.current.props.composer.onQueuedEditChange(undefined));
    expect(send).toHaveBeenCalledTimes(3);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Second, edited' }]);
    expect(result.current.queue).toEqual([]);
  });

  it.each(['reordering', 'removing'] as const)(
    'UIC-CHAT-12.5 resumes a held queue when %s the edited message uncovers a new head',
    async (change) => {
      const { result, at, send } = renderController();
      act(() => {
        result.current.send({ text: 'First' });
        result.current.send({ text: 'Second' });
        result.current.send({ text: 'Third' });
      });
      const second = requireDefined(result.current.queue[0]);
      const third = requireDefined(result.current.queue[1]);
      act(() => result.current.props.composer.onQueuedEditChange(second.id));
      await push(at(), { type: 'finish' });
      expect(send).toHaveBeenCalledTimes(1);
      const held = change === 'reordering' ? [second] : [];
      act(() => result.current.props.composer.onQueueChange([third, ...held]));
      expect(send).toHaveBeenCalledTimes(2);
      expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Third' }]);
      await push(at(), { type: 'finish' });
      expect(send).toHaveBeenCalledTimes(2);
      expect(result.current.queue).toEqual(held);
    },
  );

  it('UIC-CHAT-12.5 keeps the queue held by a stopped reply when an edit from before it ends', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: 'Third' }));
    const second = requireDefined(result.current.queue[0]);
    const third = requireDefined(result.current.queue[1]);
    act(() => result.current.props.composer.onQueuedEditChange(second.id));
    // The queue waits for the edit, then another reply starts and the reader stops it.
    await push(at(), { type: 'finish' });
    act(() => result.current.steer(third.id));
    act(() => result.current.stop());
    expect(send).toHaveBeenCalledTimes(2);
    act(() => result.current.props.composer.onQueuedEditChange(undefined));
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second']);
  });

  it('UIC-CHAT-12.5 sends the first queued message while a later one is edited', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.send({ text: 'Third' }));
    act(() =>
      result.current.props.composer.onQueuedEditChange(requireDefined(result.current.queue[1]).id),
    );
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Second' }]);
    act(() => result.current.props.composer.onQueuedEditChange(undefined));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('UIC-CHAT-12.6 lists the reader prompts for recall', async () => {
    const { result, at } = renderController({
      initialMessages: [
        textMessage('m1', 'ana', 'Hello'),
        textMessage('m2', 'helper', 'Hi, how can I help?'),
        { ...textMessage('m3', 'ana', 'Gone'), isDeleted: true },
      ],
    });
    expect(result.current.props.composer.history).toEqual([{ text: 'Hello', tokens: [] }]);
    const command = { start: 0, end: 4, kind: 'command', id: 'plan', label: '/plan' } as const;
    act(() => result.current.send({ text: '/plan dinner', tokens: [command] }));
    await push(at(), { type: 'finish' });
    // A sent command comes back as the composer's pill, by its bare label.
    expect(result.current.props.composer.history).toEqual([
      { text: 'Hello', tokens: [] },
      { text: '/plan dinner', tokens: [{ ...command, label: 'plan' }] },
    ]);
  });

  it('UIC-CHAT-12.6 keeps unchanged prompt history through assistant deltas and updates edited text', async () => {
    const { result, at } = renderController({
      initialMessages: [textMessage('first', 'ana', 'Earlier')],
    });
    act(() => result.current.send({ text: 'Next' }));
    const history = result.current.props.composer.history;
    await push(at(), { type: 'text-delta', text: 'A reply' });
    expect(result.current.props.composer.history).toBe(history);

    act(() => {
      result.current.updateMessages((messages) =>
        messages.map((message) =>
          message.id === 'first' ? textMessage('first', 'ana', 'Earlier, edited') : message,
        ),
      );
    });
    expect(result.current.props.composer.history).toEqual([
      { text: 'Earlier, edited', tokens: [] },
      { text: 'Next', tokens: [] },
    ]);
    expect(result.current.props.composer.history[1]).toBe(history[1]);
  });

  it('UIC-CHAT-12.7 times reasoning and tool calls the stream leaves untimed, by the provider clock', async () => {
    let now = 1000;
    // The provider clock times them, and dates the messages.
    const { result, at } = renderController({}, () => new Date(now));
    act(() => result.current.send({ text: 'Plan dinner' }));
    expect(result.current.messages.map((message) => message.createdAt)).toEqual([
      new Date(1000).toISOString(),
      new Date(1000).toISOString(),
    ]);
    await push(at(), { type: 'reasoning-delta', id: 'r1', text: 'Hmm' });
    now = 3500;
    await push(at(), { type: 'tool-call', id: 'call-1', name: 'search_recipes' });
    now = 4700;
    await push(at(), { type: 'tool-result', id: 'call-1', result: [] }, { type: 'finish' });
    expect(result.current.messages[1]?.parts).toMatchObject([
      { type: 'reasoning', status: 'complete', durationMs: 2500 },
      { type: 'tool-call', status: 'succeeded', durationMs: 1200 },
    ]);
  });

  it('UIC-CHAT-14.1 interrupts uploads when hidden and retries the original file on request', async () => {
    const first = deferred<{ url: string }>();
    const retry = deferred<{ url: string }>();
    const upload = vi
      .fn<ChatUploadFunction>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ url: 'done' })
      .mockReturnValueOnce(retry.promise)
      .mockReturnValueOnce(new Promise(() => {}));
    const calls = upload.mock.calls;
    let mode: 'hidden' | 'visible' = 'visible';
    const { result, rerender, unmount } = renderHook(
      () =>
        useChatController({ upload, currentUserId: 'ana', assistantId: 'helper', send: vi.fn() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <Activity mode={mode}>{children}</Activity>
        ),
      },
    );
    const file = new File(['pixels'], 'soup.png');
    const notes = new File(['text'], 'notes.txt');
    act(() => result.current.props.composer.onAttach?.([file, notes]));
    await settle();
    mode = 'hidden';
    rerender();
    expect(calls[0]?.[1].signal.aborted).toBe(true);
    mode = 'visible';
    rerender();
    expect(result.current.props.composer.attachments).toMatchObject([
      { status: 'error' },
      { status: 'complete' },
    ]);
    expect(calls).toHaveLength(2);
    const id = result.current.props.composer.attachments[0]?.id ?? '';
    act(() => result.current.props.composer.onRetryAttachment?.(id));
    expect(calls[2]?.[0]).toBe(file);
    first.resolve({ url: 'late' });
    await settle();
    expect(result.current.props.composer.attachments[0]?.status).toBe('uploading');
    retry.resolve({ url: 'retried' });
    await settle();
    expect(result.current.props.composer.attachments[0]).toMatchObject({
      url: 'retried',
      status: 'complete',
    });
    act(() => result.current.props.composer.onAttach?.([notes]));
    unmount();
    expect(calls[3]?.[1].signal.aborted).toBe(true);
  });

  it('UIC-CHAT-12.3 stops the reply when its component unmounts', () => {
    const { result, at, unmount } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    unmount();
    expect(at().context.signal.aborted).toBe(true);
  });
});

const agent: ChatSendFunction = async function* (_messages, { waitFor }) {
  yield { type: 'tool-call', id: 'call-1', name: 'delete_draft', label: 'Delete the draft' };
  yield { type: 'approval-request', id: 'call-1', await: true };
  const response = await waitFor('call-1');
  yield {
    type: 'text-delta',
    text: `The reader chose ${response.type === 'approval' ? response.decision : ''}.`,
  };
  yield { type: 'finish' };
};

function Conversation() {
  const { props } = useChatController({
    send: agent,
    currentUserId: 'ana',
    assistantId: 'helper',
  });
  return (
    <>
      <ChatTranscript>
        {props.messages.map((message) => (
          <ChatMessage key={message.id} id={message.id} status={message.status}>
            {message.parts.map((part, index) =>
              part.type === 'tool-call' ? (
                <ChatToolCall
                  key={part.id}
                  {...part}
                  onApprove={() => props.onApprove({ messageId: message.id, partId: part.id })}
                />
              ) : part.type === 'text' ? (
                <p key={index}>{part.text}</p>
              ) : null,
            )}
          </ChatMessage>
        ))}
      </ChatTranscript>
      <button type="button" onClick={() => props.composer.onSend({ text: 'Clean up my drafts' })}>
        Send
      </button>
    </>
  );
}

describe('useChatController props', () => {
  it('UIC-CHAT-15.1 hands a chat everything it needs, with stable callbacks', () => {
    const { result, rerender } = renderController({ upload: vi.fn() });
    const first = result.current.props;
    expect(Object.keys(first).sort()).toEqual([
      'canRetry',
      'composer',
      'messages',
      'onAlwaysAllow',
      'onAnswerQuestion',
      'onApprove',
      'onDeny',
      'onDismissQuestion',
      'onRetry',
      'sessionKey',
      'showUpdates',
    ]);
    expect(Object.keys(first.composer).sort()).toEqual([
      'attachments',
      'history',
      'isPending',
      'onAttach',
      'onQueueChange',
      'onQueuedEditChange',
      'onRemoveAttachment',
      'onRetryAttachment',
      'onSend',
      'onSendNow',
      'onSteer',
      'onStop',
      'queue',
    ]);
    rerender({ upload: vi.fn() });
    expect(result.current.props).toBe(first);
    expect(result.current.props.composer.onSteer).toBe(first.composer.onSteer);
    expect(result.current.props.composer.onStop).toBe(first.composer.onStop);
    // The composer's send callbacks keep their identity as the messages change within this conversation.
    const { onSend, onSendNow } = first.composer;
    act(() => result.current.updateMessages(() => [textMessage('m1', 'ana', 'Hello')]));
    expect(result.current.props).not.toBe(first);
    expect(result.current.props.composer.onSend).toBe(onSend);
    expect(result.current.props.composer.onSendNow).toBe(onSendNow);
  });

  it('UIC-CHAT-15.3 edits the conversation while the reply, the queue and the uploads carry on', async () => {
    const { result, at, send } = renderController({
      initialMessages: [textMessage('m1', 'ana', 'Hello')],
      upload: vi.fn<ChatUploadFunction>().mockResolvedValue({ url: 'pantry' }),
    });
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.props.composer.onAttach?.([new File(['Beans'], 'pantry.txt')]));
    await settle();
    act(() =>
      result.current.updateMessages((messages) => [textMessage('m0', 'ben', 'Older'), ...messages]),
    );
    expect(result.current.messages.map((message) => message.authorId)).toEqual([
      'ben',
      'ana',
      'ana',
      'helper',
    ]);
    expect(result.current.isPending).toBe(true);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Second']);
    expect(result.current.props.composer.attachments).toMatchObject([{ status: 'complete' }]);
    await push(at(), { type: 'text-delta', text: 'Soak.' }, { type: 'finish' });
    expect(result.current.messages[3]?.parts).toEqual([
      { type: 'text', text: 'Soak.', status: 'complete' },
    ]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('UIC-CHAT-15.3 resets the conversation, dropping the old reply and its queue', async () => {
    const gate = deferred();
    const send = vi.fn<ChatSendFunction>(async function* () {
      // A host stream that ignores its signal and finishes late.
      await gate.promise;
      yield { type: 'text-delta', text: 'Late text.' };
      yield { type: 'finish' };
    });
    const { result } = renderController({ send });
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Queued follow-up' }));
    const [, context] = requireDefined(send.mock.calls[0]);
    const conversation = [textMessage('b1', 'ana', 'Another conversation')];
    act(() => result.current.resetConversation(conversation));
    expect(context.signal.aborted).toBe(true);
    expect(result.current.messages).toEqual(conversation);
    expect(result.current.isPending).toBe(false);
    expect(result.current.queue).toEqual([]);
    gate.resolve();
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages).toEqual(conversation);
    act(() => result.current.resetConversation());
    expect(result.current.props.messages).toEqual([]);
  });

  it('UIC-CHAT-15.3 clears the edited queue id even when a new conversation reuses it', () => {
    const { result, send } = renderController();
    act(() => {
      result.current.props.composer.onQueueChange([{ id: 'draft', text: 'First question' }]);
      result.current.props.composer.onQueuedEditChange('draft');
      result.current.resetConversation();
    });
    act(() => {
      result.current.props.composer.onQueueChange([{ id: 'draft', text: 'New question' }]);
      result.current.steer('draft');
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.queue).toEqual([]);
    expect(result.current.messages[0]?.parts[0]).toMatchObject({ text: 'New question' });
  });

  it('UIC-CHAT-15.3 rejects the old reply waiters and ignores late responses', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Delete the draft' }));
    await push(
      at(),
      { type: 'tool-call', id: 'call-1', name: 'delete_draft' },
      { type: 'approval-request', id: 'call-1', await: true },
    );
    const waiting = at().context.waitFor('call-1');
    const messageId = requireDefined(result.current.messages[1]).id;
    act(() => result.current.resetConversation([textMessage('b1', 'ana', 'Fresh start')]));
    await expect(waiting).rejects.toThrow('This operation was aborted');
    act(() => result.current.props.onApprove({ messageId, partId: 'call-1' }));
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages).toEqual([textMessage('b1', 'ana', 'Fresh start')]);
  });

  it('UIC-CHAT-15.3 retries a failed reply of the new conversation from scratch', async () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(at(), { type: 'text-delta', text: 'Partial' }, { type: 'error', message: 'Busy.' });
    const failed = requireDefined(result.current.messages[1]);
    const question = textMessage('b1', 'ana', 'Plan lunch');
    act(() => result.current.resetConversation([question, { ...failed, parts: [] }]));
    act(() => result.current.retry());
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages).toEqual([question]);
  });

  it('UIC-CHAT-15.1 drives a rendered approval through the props', async () => {
    const user = userEvent.setup();
    render(<Conversation />);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const approval = await screen.findByRole('group', { name: 'Allow “Delete the draft”?' });
    await user.click(within(approval).getByRole('button', { name: /Approve/ }));
    expect(await screen.findByText('The reader chose approved.')).toBeInTheDocument();
  });
});
