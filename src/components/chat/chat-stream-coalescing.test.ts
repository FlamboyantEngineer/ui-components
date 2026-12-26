import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createTestSend,
  renderController,
  settle,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';
import { pause } from '../../../test/timers.js';
import { useChatController } from './chat-controller.js';

/** Lets pushed events reach the controller, without waiting for the next frame. */
const deliver = () => pause(0);

const deltas = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ type: 'text-delta' as const, text: `${index} ` }));

/** The controller, with how many times it rendered. */
function renderCounted() {
  const testSend = createTestSend();
  const renders = { count: 0 };
  const view = renderHook(() => {
    renders.count += 1;
    return useChatController({ send: testSend.send, currentUserId: 'ana', assistantId: 'helper' });
  });
  return { ...view, ...testSend, renders };
}

describe('useChatController stream coalescing', () => {
  it('UIC-CHAT-12.1 writes a burst of deltas to the conversation once, on the next frame', async () => {
    const { result, at, renders } = renderCounted();
    act(() => result.current.send({ text: 'Soak the beans?' }));
    const before = result.current.messages;
    const rendersBefore = renders.count;
    // The frame is held until the deltas have arrived: on a busy machine jsdom's frame timer can
    // otherwise run before the zero-delay timer that delivers them.
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) =>
      frames.push(callback),
    );
    at().push(...deltas(20));
    await deliver();
    expect(result.current.messages).toBe(before);
    vi.restoreAllMocks();
    act(() => {
      for (const frame of frames.splice(0)) frame(performance.now());
    });
    await settle();
    expect(renders.count - rendersBefore).toBe(1);
    expect(result.current.messages[1]?.parts).toEqual([
      {
        type: 'text',
        text: deltas(20)
          .map(({ text }) => text)
          .join(''),
        status: 'streaming',
      },
    ]);
  });

  it('UIC-CHAT-12.1 writes streamed text without a frame, as in a background tab, once per wait', async () => {
    const { result, at, renders } = renderCounted();
    act(() => result.current.send({ text: 'Soak the beans?' }));
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const rendersBefore = renders.count;
    at().push(...deltas(5));
    await deliver();
    await waitFor(() =>
      expect(result.current.messages[1]?.parts[0]).toMatchObject({ text: '0 1 2 3 4 ' }),
    );
    expect(renders.count - rendersBefore).toBe(1);
    expect(result.current.isPending).toBe(true);
    // The next text waits again, rather than on the write that is over.
    at().push({ type: 'text-delta', text: 'done' });
    await waitFor(() =>
      expect(result.current.messages[1]?.parts[0]).toMatchObject({ text: '0 1 2 3 4 done' }),
    );
    expect(renders.count - rendersBefore).toBe(2);
  });

  it.each(['stop', 'steer', 'sendNow'] as const)(
    'UIC-CHAT-12.1 keeps already received text when %s comes before the next frame',
    async (action) => {
      const { result, at } = renderCounted();
      act(() => result.current.send({ text: 'Hello' }));
      const original = at();
      original.context.onSteer(() => {});
      original.push({ type: 'text-delta', text: 'Good' });
      await settle();
      const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
      const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
      try {
        original.push({ type: 'text-delta', text: ' morning' });
        await deliver();
        expect(result.current.messages[1]?.parts[0]).toMatchObject({ text: 'Good' });
        act(() => {
          if (action === 'stop') result.current.stop();
          else if (action === 'sendNow') result.current.sendNow({ text: 'Next' });
          else {
            result.current.props.composer.onQueueChange([{ id: 'next', text: 'Next' }]);
            result.current.steer('next');
          }
          original.push({ type: 'text-delta', text: ', and later' });
        });
        await deliver();
        // A steer goes into the running reply (UIC-CHAT-12.9): the text so far stays in the reply
        // before it, which completes, and what streams later goes to the reply after it.
        expect(result.current.messages[1]).toMatchObject({
          status: action === 'stop' ? 'cancelled' : 'complete',
          parts: [{ text: 'Good morning' }],
        });
      } finally {
        frame.mockRestore();
        cancel.mockRestore();
      }
    },
  );

  it('UIC-CHAT-13.3 ignores Always allow after a buffered result settles the call', async () => {
    const event = { type: 'tool-result', id: 'call', result: 'Done' } as const;
    const onAlwaysAllowedChange = vi.fn();
    const { result, at, target } = renderController({ onAlwaysAllowedChange });
    act(() => result.current.send({ text: 'Clean up' }));
    at().push(
      { type: 'tool-call', id: 'call', name: 'delete_draft' },
      { type: 'approval-request', id: 'call' },
    );
    await deliver();
    const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    try {
      at().push(event);
      await deliver();
      expect(result.current.messages[1]?.parts[0]).toMatchObject({
        status: 'approval-requested',
        name: 'delete_draft',
      });
      act(() => result.current.props.onAlwaysAllow(target('call')));
      expect(onAlwaysAllowedChange).not.toHaveBeenCalled();
      expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'succeeded' });
    } finally {
      frame.mockRestore();
      cancel.mockRestore();
    }
  });

  it.each([{ name: 'archive_draft' }, { target: 'Second' }, { args: { file: 'Second' } }])(
    'UIC-CHAT-13.3 rejects a changed call before the next frame (%j)',
    async (change) => {
      const onAlwaysAllowedChange = vi.fn();
      const { result, at, target, send } = renderController({ onAlwaysAllowedChange });
      act(() => result.current.send({ text: 'Clean up' }));
      const call = {
        type: 'tool-call',
        id: 'call',
        name: 'delete_draft',
        target: 'First',
        args: { file: 'First' },
      } as const;
      at().push(call, { type: 'approval-request', id: 'call' });
      await deliver();
      const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
      try {
        at().push({ ...call, ...change });
        await deliver();
        act(() => result.current.props.onAlwaysAllow(target('call')));
        expect(onAlwaysAllowedChange).not.toHaveBeenCalled();
        expect(result.current.messages[1]).toMatchObject({
          status: 'error',
          parts: [{ ...call, status: 'cancelled' }],
        });
        expect(send).toHaveBeenCalledTimes(1);
      } finally {
        frame.mockRestore();
      }
    },
  );

  it('UIC-CHAT-12.1 writes an approval request and the end of the reply at once', async () => {
    const { result, at } = renderCounted();
    act(() => result.current.send({ text: 'Clean up' }));
    at().push(...deltas(3), { type: 'tool-call', id: 'call-1', name: 'delete_draft' });
    at().push({ type: 'approval-request', id: 'call-1', await: true });
    await deliver();
    expect(result.current.messages[1]?.parts.map((part) => part.type)).toEqual([
      'text',
      'tool-call',
    ]);
    at().push(...deltas(2), { type: 'finish' });
    await deliver();
    expect(result.current.isPending).toBe(false);
    expect(result.current.messages[1]).toMatchObject({ status: 'complete' });
  });

  it('UIC-CHAT-12.1 shows the host an update with what streamed so far', async () => {
    const { result, at } = renderCounted();
    act(() => result.current.send({ text: 'Soak the beans?' }));
    at().push(...deltas(2));
    await deliver();
    act(() =>
      result.current.updateMessages((messages) => [textMessage('m0', 'ben', 'Older'), ...messages]),
    );
    expect(result.current.messages.map(({ parts }) => parts[0])).toMatchObject([
      { text: 'Older' },
      { text: 'Soak the beans?' },
      { text: '0 1 ' },
    ]);
    await settle();
    expect(result.current.messages[2]?.parts[0]).toMatchObject({ text: '0 1 ' });
  });
});
