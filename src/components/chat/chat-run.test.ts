import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createTestSend,
  push,
  renderController,
  settle,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatSendFunction } from './chat-controller.js';
import { createChatEngine } from './chat-engine.js';

const call = { type: 'tool-call', id: 'call', name: 'read_recipe' } as const;
const approval = { type: 'approval-request', id: 'call', await: true } as const;
const finish = { type: 'finish' } as const;

describe('useChatController request lifetime', () => {
  it('UIC-CHAT-13.3 refuses to transfer automatic approval to a different tool', async () => {
    const { result, at, send } = renderController({ alwaysAllowed: [call.name] });
    act(() => result.current.send({ text: 'Read the recipe' }));
    await push(at(), call, { ...approval, await: false }, { ...call, name: 'edit_recipe' }, finish);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages[1]).toMatchObject({
      status: 'error',
      parts: [{ ...call, status: 'cancelled' }],
    });
  });

  it('UIC-CHAT-13.1 aborts and rejects outstanding waiters before iterator cleanup', async () => {
    const cleanup = vi.fn();
    const rejected = vi.fn();
    const send: ChatSendFunction = async function* (_, { signal, waitFor }) {
      try {
        void waitFor(call.id).catch(rejected);
        yield call;
        yield approval;
        yield approval;
      } finally {
        if (!signal.aborted)
          await new Promise((resolve) => {
            signal.addEventListener('abort', resolve);
          });
        cleanup();
      }
    };
    const { result } = renderController({ send });
    act(() => result.current.send({ text: 'Read the recipe' }));
    act(() => result.current.send({ text: 'Next' }));
    await settle();
    expect(result.current.isPending).toBe(false);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ name: 'AbortError' }));
    expect(result.current.messages[1]?.status).toBe('error');
    expect(result.current.queue).toMatchObject([{ text: 'Next' }]);
  });

  it.each(['unknown', 'result', 'removed', 'answered', 'deleted'] as const)(
    'UIC-CHAT-13.1 UIC-CHAT-15.3 fails an awaited approval without a live prompt (%s)',
    async (cause) => {
      const { result, at, send } = renderController();
      act(() => result.current.send({ text: 'Read the recipe' }));
      act(() => result.current.send({ text: 'Next' }));
      const waiting = at().context.waitFor(call.id);
      if (cause === 'unknown') await push(at(), approval);
      else {
        await push(at(), call, approval);
        if (cause === 'result')
          await push(at(), { type: 'tool-result', id: call.id, result: 'Done' });
        else
          act(() =>
            result.current.updateMessages((messages) =>
              messages.map((message) => {
                if (message.authorId !== 'helper') return message;
                if (cause === 'deleted') return { ...message, isDeleted: true };
                if (cause === 'answered')
                  return { ...message, parts: [{ ...call, status: 'denied' }] };
                return { ...message, parts: [] };
              }),
            ),
          );
      }
      expect(result.current.isPending).toBe(false);
      expect(result.current.messages[1]?.status).toBe('error');
      expect(result.current.queue).toMatchObject([{ text: 'Next' }]);
      expect(send).toHaveBeenCalledTimes(1);
      await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    },
  );

  it('UIC-CHAT-13.1 rejects an unanswered question when its reply leaves the conversation', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Choose a recipe' }));
    await push(at(), {
      type: 'question',
      id: 'card',
      await: true,
      questions: [
        {
          id: 'dish',
          question: 'Which dish?',
          selectionMode: 'single',
          options: [{ id: 'stew', label: 'Stew' }],
        },
      ],
    });
    const waiting = at().context.waitFor('card');
    act(() => result.current.updateMessages((messages) => messages.slice(0, -1)));
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages).toHaveLength(1);
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('UIC-CHAT-13.1 allows early registration and a result after the actual decision', async () => {
    const { result, at, target } = renderController();
    act(() => result.current.send({ text: 'Read the recipe' }));
    const waiting = at().context.waitFor(call.id);
    act(() =>
      result.current.updateMessages((messages) => [
        textMessage('old', 'ana', 'Older'),
        ...messages,
      ]),
    );
    await push(at(), call, approval);
    act(() => result.current.props.onApprove(target(call.id)));
    await expect(waiting).resolves.toEqual({ type: 'approval', decision: 'approved' });
    await push(at(), { type: 'tool-result', id: call.id, result: 'Done' }, finish);
    expect(result.current.messages.at(-1)?.status).toBe('complete');
  });

  it('UIC-CHAT-12.4 UIC-CHAT-15.1 makes only the current failed reply eligible for retry', async () => {
    const { result, at } = renderController();
    const key = result.current.props.sessionKey;
    act(() => result.current.send({ text: 'Read the recipe' }));
    await push(at(), { type: 'error', message: 'Busy' });
    const failed = requireDefined(result.current.messages.at(-1));
    expect(result.current.props.canRetry(failed)).toBe(true);
    act(() =>
      result.current.updateMessages((messages) => [
        ...messages,
        textMessage('notice', 'ana', 'More'),
      ]),
    );
    expect(result.current.props.canRetry(failed)).toBe(true);
    act(() => result.current.send({ text: 'Next' }));
    expect(result.current.props.canRetry(failed)).toBe(false);
    await push(at(), finish);
    expect(result.current.props.canRetry(failed)).toBe(false);
    expect(result.current.props.sessionKey).toBe(key);
    act(() => result.current.resetConversation([failed]));
    expect(result.current.props.sessionKey).not.toBe(key);
    expect(result.current.props.canRetry(failed)).toBe(true);
    // Restored, a failed last message is the controller's to retry only when its assistant wrote it.
    const theirs = { ...textMessage('theirs', 'ana', 'Sent'), status: 'error' as const };
    act(() => result.current.resetConversation([failed, theirs]));
    expect(result.current.props.canRetry(theirs)).toBe(false);
    act(() => result.current.props.onRetry(theirs.id));
    expect(result.current.messages).toEqual([failed, theirs]);
  });
});

describe('chat engine publications', () => {
  it('UIC-CHAT-12.1 UIC-CHAT-15.3 publishes a single start and finish, skipping identity updates', async () => {
    const { send, at } = createTestSend();
    const engine = createChatEngine(
      () => ({
        send,
        currentUserId: 'ana',
        assistantId: 'helper',
        failureText: 'Busy',
        getNow: () => new Date(),
      }),
      [],
    );
    engine.send({ text: 'First' });
    await push(at(), finish);
    const updates: boolean[] = [];
    const unsubscribe = engine.store.subscribe(() => updates.push(engine.store.get().isPending));
    engine.send({ text: 'Second' });
    await push(at(), finish);
    engine.updateMessages((messages) => messages);
    expect(updates).toEqual([true, false]);
    unsubscribe();
    engine.dispose();
  });
});

describe('useChatController request identity', () => {
  it.each(['same run', 'continuation'] as const)(
    'UIC-CHAT-13.1 retains request IDs even after the host removes an answered part (%s)',
    async (phase) => {
      const { result, target, at } = renderController();
      act(() => result.current.send({ text: 'Read' }));
      await push(at(), call, { ...approval, await: phase === 'same run' });
      act(() => result.current.props.onApprove(target(call.id)));
      if (phase === 'same run') {
        await expect(at().context.waitFor(call.id)).resolves.toMatchObject({
          decision: 'approved',
        });
      } else {
        await push(at(), finish);
      }
      act(() =>
        result.current.updateMessages((messages) =>
          messages.map((message) =>
            message.authorId === 'helper' ? { ...message, parts: [] } : message,
          ),
        ),
      );
      await push(at(), call, approval);
      expect(result.current.messages.at(-1)?.status).toBe('error');
      expect(result.current.isPending).toBe(false);
      await expect(at().context.waitFor(call.id)).rejects.toMatchObject({ name: 'AbortError' });
    },
  );

  it.each(['waiting', 'approved', 'queued'] as const)(
    'UIC-CHAT-13.3 UIC-CHAT-15.3 rejects a changed call from updateMessages while %s',
    async (state) => {
      const { result, at, send, target } = renderController();
      act(() => result.current.send({ text: 'Read' }));
      await push(at(), call, { ...approval, await: state === 'waiting' });
      const address = target(call.id);
      if (state === 'queued') await push(at(), finish);
      if (state === 'approved') act(() => result.current.props.onApprove(address));
      act(() =>
        result.current.updateMessages((messages) =>
          messages.map((message) => ({
            ...message,
            parts: message.parts.map((part) =>
              part.type === 'tool-call' ? { ...part, name: 'write_recipe' } : part,
            ),
          })),
        ),
      );
      act(() => result.current.props.onApprove(address));
      await push(at(), finish);
      expect(result.current.messages.at(-1)).toMatchObject({
        status: 'error',
        parts: [{ ...call, status: 'cancelled' }],
      });
      expect(send).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-CHAT-11.3 UIC-CHAT-13.1 accepts the display fields of a whole card without letting them settle a prompt', async () => {
    const { result, at, target } = renderController();
    act(() => result.current.send({ text: 'Read' }));
    const copied = {
      ...call,
      label: 'Reading',
      status: 'running',
      approval: { decision: 'approved' },
      result: 'Old',
    } as const;
    await push(at(), call, approval, copied);
    const part = result.current.messages.at(-1)?.parts[0];
    expect(part).toMatchObject({ label: 'Reading', status: 'approval-requested' });
    expect(part).not.toHaveProperty('result');
    act(() => result.current.props.onDeny(target(call.id)));
    await expect(at().context.waitFor(call.id)).resolves.toMatchObject({ decision: 'denied' });
  });
});

describe('useChatController synchronous abort listeners', () => {
  const replacement = [textMessage('new', 'ana', 'New thread')];
  it.each(['sendNow', 'steer'] as const)(
    'UIC-CHAT-15.3 discards a waiting %s when the abort of a stop resets the conversation',
    async (action) => {
      const { result, at, send } = renderController();
      act(() => result.current.send({ text: 'First' }));
      at().context.signal.addEventListener('abort', () =>
        result.current.resetConversation(replacement),
      );
      if (action === 'sendNow') act(() => result.current.sendNow({ text: 'Old' }));
      else {
        act(() => result.current.send({ text: 'Old' }));
        const entry = requireDefined(result.current.queue[0]);
        act(() => result.current.steer(entry.id));
      }
      // A steer never aborts the reply (UIC-CHAT-12.9); the reader's Stop does.
      expect(at().context.signal.aborted).toBe(false);
      act(() => result.current.stop());
      await settle();
      expect(result.current.messages).toEqual(replacement);
      expect(result.current.isPending).toBe(false);
      expect(result.current.queue).toEqual([]);
      expect(send).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-CHAT-15.3 Stop leaves a run started by its abort listener intact when the old ID recurs', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    const oldId = requireDefined(result.current.messages.at(-1)).id;
    const next = textMessage(oldId, 'helper', 'New thread');
    at().context.signal.addEventListener('abort', () => {
      result.current.resetConversation([next]);
      result.current.send({ text: 'Fresh' });
    });
    act(() => result.current.stop());
    expect(result.current.messages[0]).toEqual(next);
    expect(result.current.isPending).toBe(true);
    await push(at(), finish);
    expect(result.current.messages.at(-1)?.status).toBe('complete');
  });

  it('UIC-CHAT-15.3 rejects reentrant commands during reset and accepts the next send', () => {
    const { result, at, send } = renderController();
    act(() => result.current.send({ text: 'Old' }));
    at().context.signal.addEventListener('abort', () => result.current.send({ text: 'Discard' }));
    act(() => result.current.resetConversation(replacement));
    act(() => result.current.send({ text: 'Fresh' }));
    expect(result.current.queue).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toEqual([{ type: 'text', text: 'Fresh' }]);
  });
});
