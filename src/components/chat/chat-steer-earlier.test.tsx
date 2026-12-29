import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { push, renderController } from '../../../test/chat-controller-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatStreamEvent } from './chat-stream.js';

const question: ChatStreamEvent = {
  type: 'question',
  id: 'q1',
  questions: [
    {
      id: 'dish',
      question: 'Which dish?',
      selectionMode: 'single',
      options: [{ id: 'stew', label: 'Stew' }],
    },
  ],
};

/** A run that asked what `asked` says before the reader steered it with "Steer". */
async function steered(...asked: ChatStreamEvent[]) {
  const view = renderController();
  act(() => view.result.current.send({ text: 'First' }));
  view.at().context.onSteer(() => {});
  await push(view.at(), ...asked);
  act(() => view.result.current.sendNow({ text: 'Steer' }));
  return view;
}

const callIn = (message: { parts: readonly { type: string; id?: string }[] } | undefined) =>
  message?.parts.find((part) => part.type === 'tool-call' && part.id === 'c1');

describe('Chat controller: what a reply asked before a steer', () => {
  it('UIC-CHAT-12.9 runs a call approved after a steer once the run finishes', async () => {
    const { result, at, send } = await steered(
      { type: 'tool-call', id: 'c1', name: 'deploy' },
      { type: 'approval-request', id: 'c1' },
    );
    const earlier = requireDefined(result.current.messages[1]);
    act(() => result.current.props.onApprove({ messageId: earlier.id, partId: 'c1' }));
    await push(at(0), { type: 'text-delta', text: 'Meanwhile' }, { type: 'finish' });
    // The reply that asked continues, with its call still to run.
    expect(send).toHaveBeenCalledTimes(2);
    expect(at(1).messages.at(-1)?.id).toBe(earlier.id);
    expect(callIn(at(1).messages.at(-1))).toMatchObject({ status: 'running' });
    await push(at(1), { type: 'tool-result', id: 'c1', result: 'Deployed' }, { type: 'finish' });
    expect(callIn(result.current.messages[1])).toMatchObject({ status: 'succeeded' });
    expect(result.current.isPending).toBe(false);
  });

  it('UIC-CHAT-12.9 dismisses an approval asked before a steer when a message is sent', async () => {
    const view = renderController();
    act(() => view.result.current.send({ text: 'First' }));
    view.at().context.onSteer(() => {});
    const waiting = view.at().context.waitFor('c1');
    await push(
      view.at(),
      { type: 'tool-call', id: 'c1', name: 'deploy' },
      { type: 'approval-request', id: 'c1', await: true },
    );
    act(() => view.result.current.sendNow({ text: 'Steer' }));
    act(() => view.result.current.send({ text: 'Never mind' }));
    await expect(waiting).resolves.toMatchObject({ type: 'approval', decision: 'denied' });
    expect(callIn(view.result.current.messages[1])).toMatchObject({ status: 'denied' });
  });

  it('UIC-CHAT-12.9 holds the queue for a question asked before a steer', async () => {
    const view = renderController();
    act(() => view.result.current.send({ text: 'First' }));
    view.at().context.onSteer(() => {});
    act(() => view.result.current.send({ text: 'Queued' }));
    await push(view.at(), question);
    act(() => view.result.current.sendNow({ text: 'Steer' }));
    await push(view.at(0), { type: 'text-delta', text: 'Done' }, { type: 'finish' });
    expect(view.send).toHaveBeenCalledTimes(1);
    expect(view.result.current.queue).toHaveLength(1);
    const earlier = requireDefined(view.result.current.messages[1]);
    act(() => view.result.current.props.onDismissQuestion({ messageId: earlier.id, partId: 'q1' }));
    expect(view.at(1).messages.at(-1)?.id).toBe(earlier.id);
    await push(view.at(1), { type: 'finish' });
    expect(view.result.current.queue).toHaveLength(0);
    expect(view.at(2).messages.at(-1)?.parts).toMatchObject([{ type: 'text', text: 'Queued' }]);
  });

  it('UIC-CHAT-12.9 leaves a steer an ordinary queued message when the reply stops', () => {
    const { result } = renderController();
    act(() => result.current.send({ text: 'First' }));
    act(() => result.current.sendNow({ text: 'Steer' }));
    expect(result.current.queue[0]).toMatchObject({ text: 'Steer', isSteer: true });
    act(() => result.current.stop());
    expect(result.current.queue[0]?.text).toBe('Steer');
    expect(result.current.queue[0]?.isSteer).not.toBe(true);
  });

  it('UIC-CHAT-12.9 stopping leaves an approved earlier reply complete', async () => {
    const { result, send } = await steered(
      { type: 'tool-call', id: 'c1', name: 'deploy' },
      { type: 'approval-request', id: 'c1' },
    );
    const earlier = requireDefined(result.current.messages[1]);
    act(() => result.current.props.onApprove({ messageId: earlier.id, partId: 'c1' }));
    act(() => result.current.stop());
    expect(result.current.messages[1]?.status).toBe('complete');
    expect(callIn(result.current.messages[1])).toMatchObject({ status: 'cancelled' });
    expect(result.current.messages[3]?.status).toBe('cancelled');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
