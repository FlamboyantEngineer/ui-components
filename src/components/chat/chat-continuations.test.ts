import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  push,
  renderController,
  settle,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';

const call = { type: 'tool-call', id: 'call', name: 'rename_recipe' } as const;
const request = { type: 'approval-request', id: 'call', scopeLabel: 'this conversation' } as const;
const approvals = [
  { action: 'onApprove', approval: { decision: 'approved' } },
  { action: 'onAlwaysAllow', approval: { decision: 'always' } },
  { action: 'automatic', approval: { isAutoApproved: true } },
] as const;

describe.each(approvals)('useChatController $action continuation', ({ action, approval }) => {
  it.each(['finish', 'exhaustion'] as const)(
    'UIC-CHAT-13.2 UIC-CHAT-13.3 keeps the approved call running across %s until its result',
    async (ending) => {
      const { target, result, at, send } = renderController({
        alwaysAllowed: action === 'automatic' ? ['rename_recipe'] : undefined,
      });
      act(() => result.current.send({ text: 'Rename the recipe' }));
      await push(at(), call, request);
      if (action !== 'automatic') act(() => result.current.props[action](target('call')));
      const replyId = result.current.messages[1]?.id;
      const expected = {
        id: replyId,
        parts: [
          {
            id: 'call',
            status: 'running',
            approval: { scopeLabel: request.scopeLabel, ...approval },
          },
        ],
      };
      expect(send).toHaveBeenCalledTimes(1);
      expect(result.current.messages[1]).toMatchObject(expected);
      if (ending === 'finish') await push(at(), { type: 'finish' });
      else {
        at().end();
        await settle();
      }
      expect(send).toHaveBeenCalledTimes(2);
      expect(at().messages.at(-1)).toMatchObject({ ...expected, status: 'complete' });
      expect(result.current.messages[1]).toMatchObject({ ...expected, status: 'streaming' });
      expect(result.current.messages).toHaveLength(2);
      await push(at(), { type: 'tool-result', id: 'call', result: 'Renamed' }, { type: 'finish' });
      expect(result.current.messages[1]).toMatchObject({
        id: replyId,
        status: 'complete',
        parts: [{ id: 'call', status: 'succeeded', result: 'Renamed', approval }],
      });
      expect(result.current.messages).toHaveLength(2);
      expect(send).toHaveBeenCalledTimes(2);
    },
  );

  it.each(['stop', 'error'] as const)(
    'UIC-CHAT-11.7 UIC-CHAT-13.2 cancels approved unfinished work on %s before finish',
    async (ending) => {
      const { target, result, at, send } = renderController({
        alwaysAllowed: action === 'automatic' ? ['rename_recipe'] : undefined,
      });
      act(() => result.current.send({ text: 'Rename the recipe' }));
      await push(at(), call, request);
      if (action !== 'automatic') act(() => result.current.props[action](target('call')));
      if (ending === 'stop') act(() => result.current.stop());
      else await push(at(), { type: 'error', message: 'Unavailable' });
      await settle();
      expect(result.current.messages[1]).toMatchObject({
        status: ending === 'stop' ? 'cancelled' : 'error',
        parts: [{ id: 'call', status: 'cancelled', approval }],
      });
      expect(send).toHaveBeenCalledTimes(1);
      expect(at().context.signal.aborted).toBe(true);
    },
  );
});

describe('useChatController continuation settlement', () => {
  it('UIC-CHAT-13.2 preserves approval while another request delays continuation and reports a failed result', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Rename the recipe' }));
    await push(
      at(),
      call,
      request,
      { type: 'tool-call', id: 'other', name: 'delete_draft' },
      { type: 'approval-request', id: 'other' },
    );
    act(() => result.current.props.onApprove(target('call')));
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages[1]).toMatchObject({
      status: 'complete',
      parts: [
        { id: 'call', status: 'running' },
        { id: 'other', status: 'approval-requested' },
      ],
    });
    act(() => result.current.props.onDeny(target('other')));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts[0]).toMatchObject({ id: 'call', status: 'running' });
    await push(
      at(),
      { type: 'tool-result', id: 'call', error: 'Recipe is locked' },
      { type: 'finish' },
    );
    expect(result.current.messages[1]?.parts[0]).toMatchObject({
      id: 'call',
      status: 'failed',
      error: 'Recipe is locked',
      approval: { decision: 'approved' },
    });
    expect(result.current.messages).toHaveLength(2);
  });

  it('UIC-CHAT-11.7 UIC-CHAT-13.2 keeps a result received before settlement', async () => {
    const { target, result, at } = renderController();
    act(() => result.current.send({ text: 'Rename the recipe' }));
    await push(at(), call, request);
    act(() => result.current.props.onApprove(target('call')));
    await push(at(), { type: 'tool-result', id: 'call', result: 'Renamed' }, { type: 'finish' });
    expect(at().messages.at(-1)?.parts[0]).toMatchObject({
      status: 'succeeded',
      result: 'Renamed',
    });
    await push(at(), { type: 'finish' });
    expect(result.current.messages[1]?.parts[0]).toMatchObject({
      status: 'succeeded',
      result: 'Renamed',
    });
  });

  it.each(['stop', 'error'] as const)(
    'UIC-CHAT-11.7 UIC-CHAT-13.2 cancels approved work on %s during continuation',
    async (ending) => {
      const { result, at, send } = renderController({ alwaysAllowed: ['rename_recipe'] });
      act(() => result.current.send({ text: 'Rename the recipe' }));
      await push(at(), call, request, { type: 'finish' });
      expect(send).toHaveBeenCalledTimes(2);
      if (ending === 'stop') act(() => result.current.stop());
      else await push(at(), { type: 'error', message: 'Unavailable' });
      await settle();
      expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'cancelled' });
      expect(send).toHaveBeenCalledTimes(2);
      expect(at().context.signal.aborted).toBe(true);
    },
  );
});

describe('useChatController continuation scheduling', () => {
  const old = {
    ...textMessage('old', 'helper', ''),
    parts: [
      { ...call, status: 'approval-requested', approval: {} },
      { ...call, id: 'other', status: 'approval-requested', approval: {} },
    ] as const,
  };
  const initialMessages = [old, textMessage('notice', 'ana', 'Earlier')];
  const first = { messageId: old.id, partId: call.id };
  const second = { messageId: old.id, partId: 'other' };
  const finish = { type: 'finish' } as const;

  it.each(['finish', 'stop'] as const)(
    'UIC-CHAT-13.2 discards a response when its card is replaced before %s',
    async (ending) => {
      const { result, at, send } = renderController({ initialMessages });
      act(() => result.current.send({ text: 'First' }));
      act(() => result.current.props.onApprove(first));
      act(() => result.current.props.onDeny(second));
      act(() =>
        result.current.updateMessages((messages) =>
          messages.map((message) =>
            message.id === old.id ? textMessage(old.id, 'helper', 'Replacement') : message,
          ),
        ),
      );
      const replacement = result.current.messages[0];
      if (ending === 'finish') await push(at(), finish);
      else act(() => result.current.stop());
      expect(result.current.messages[0]).toBe(replacement);
      expect(send).toHaveBeenCalledTimes(1);
      expect(result.current.isPending).toBe(false);
    },
  );

  it('UIC-CHAT-13.3 ignores an always-allow action for a deleted card', () => {
    const { result, send } = renderController({ initialMessages });
    const allow = result.current.props.onAlwaysAllow;
    act(() =>
      result.current.updateMessages((messages) =>
        messages.map((message) => ({ ...message, isDeleted: true })),
      ),
    );
    const snapshot = result.current.messages;
    act(() => allow(first));
    expect(result.current.messages).toBe(snapshot);
    expect(send).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-13.4 dismisses a waiting request even after a different reply has continued', async () => {
    const { result, at, send } = renderController({ initialMessages });
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Second' }));
    act(() => result.current.props.onApprove(first));
    act(() => result.current.props.onDeny(second));
    await push(at(), call, request, finish);
    expect(at().messages.at(-1)?.id).toBe(old.id);
    await push(at(), finish);
    expect(send).toHaveBeenCalledTimes(2);
    act(() => result.current.send({ text: 'Third' }));
    expect(result.current.messages[3]?.parts[0]).toMatchObject({ status: 'denied' });
    expect(at().messages.at(-1)?.parts).toMatchObject([{ text: 'Second' }]);
    await push(at(), finish);
    expect(at().messages.at(-1)?.parts).toMatchObject([{ text: 'Third' }]);
    expect(result.current.queue).toEqual([]);
  });

  it('UIC-CHAT-13.2 continues an older reply once, before ordinary queued work', async () => {
    const { result, at, send } = renderController({ initialMessages });
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.send({ text: 'Next' }));
    act(() => result.current.props.onApprove(first));
    act(() => result.current.props.onApprove(second));
    expect(send).toHaveBeenCalledTimes(1);
    await push(at(), finish);
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)).toMatchObject({
      id: old.id,
      parts: [
        { id: call.id, status: 'running' },
        { id: 'other', status: 'running' },
      ],
    });
    await push(
      at(),
      { type: 'tool-result', id: call.id, result: 'Done' },
      { type: 'tool-result', id: 'other', result: 'Done' },
      finish,
    );
    expect(send).toHaveBeenCalledTimes(3);
    expect(at().messages.at(-1)?.parts).toMatchObject([{ text: 'Next' }]);
    expect(result.current.queue).toEqual([]);
  });

  it.each(['stop', 'error', 'reset', 'remove'] as const)(
    'UIC-CHAT-13.2 discards queued continuations on %s',
    async (ending) => {
      const { result, at, send } = renderController({ initialMessages });
      act(() => result.current.send({ text: 'First' }));
      act(() => result.current.props.onApprove(first));
      act(() => result.current.props.onDeny(second));
      if (ending === 'stop') act(() => result.current.stop());
      else if (ending === 'error') await push(at(), { type: 'error', message: 'Busy' });
      else if (ending === 'reset') act(() => result.current.resetConversation(initialMessages));
      else {
        act(() =>
          result.current.updateMessages((messages) =>
            messages.filter((message) => message.id !== old.id),
          ),
        );
        await push(at(), finish);
      }
      if (ending === 'stop' || ending === 'error') {
        expect(result.current.messages[0]).toMatchObject({
          status: 'cancelled',
          parts: [{ status: 'cancelled' }, { status: 'denied' }],
        });
      }
      act(() => result.current.send({ text: 'Another turn' }));
      await push(at(), finish);
      expect(send).toHaveBeenCalledTimes(2);
      expect(result.current.isPending).toBe(false);
    },
  );

  it.each([undefined, 123])(
    'UIC-CHAT-12.7 times the call from before approval unless given %s',
    async (durationMs) => {
      let now = 1000;
      const { result, at, target } = renderController({}, () => new Date(now));
      act(() => result.current.send({ text: 'Rename the recipe' }));
      await push(at(), call, request, finish);
      now = 4000;
      act(() => result.current.props.onApprove(target(call.id)));
      now = 6000;
      await push(at(), { type: 'tool-result', id: call.id, result: 'Done', durationMs }, finish);
      expect(result.current.messages.at(-1)?.parts[0]).toMatchObject({
        durationMs: durationMs ?? 5000,
      });
    },
  );
});
