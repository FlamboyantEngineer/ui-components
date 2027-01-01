import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { push, renderController, settle } from '../../../test/chat-controller-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { Chat } from './chat.js';
import type { ChatParticipant } from './chat-conversation.js';
import { emptySessionInfo } from './chat-session-info.js';
import { reduceChatStream } from './chat-stream.js';

/** A clock the test moves by hand, for the provider's `getNow`. */
function createClock(start = Date.UTC(2026, 3, 20, 10)) {
  let now = start;
  return {
    getNow: () => new Date(now),
    advance: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}

const participants: readonly ChatParticipant[] = [
  { id: 'ana', name: 'Ana', kind: 'person' },
  { id: 'helper', name: 'Helper', kind: 'assistant' },
];

/** The value the details show for the row `label`. */
function readRow(dialog: HTMLElement, label: string) {
  const term = within(dialog).getByText(label, { selector: 'dt' });
  return term.nextElementSibling?.textContent;
}

describe('useChatController session details', () => {
  it('UIC-CHAT-12.17 sums the tokens and lists each model once, in the order they answered', async () => {
    const { result, at } = renderController();
    expect(result.current.sessionInfo).toEqual(emptySessionInfo);
    act(() => result.current.send({ text: 'Plan the trip' }));
    await push(
      at(),
      { type: 'model', provider: 'Northwind', model: 'atlas-large' },
      { type: 'tokens', input: 1200, reasoning: 300, output: 80 },
      { type: 'text-delta', text: 'Here is a plan.' },
      { type: 'tokens', input: 400, output: 20 },
      { type: 'finish' },
    );
    act(() => result.current.send({ text: 'Shorter' }));
    await push(
      at(),
      { type: 'model', provider: 'Northwind', model: 'atlas-large' },
      { type: 'model', provider: 'Southwind', model: 'brisk-small' },
      { type: 'tokens', input: 100, reasoning: Number.NaN, output: -5 },
      { type: 'finish' },
    );
    expect(result.current.sessionInfo.models).toEqual([
      { provider: 'Northwind', model: 'atlas-large' },
      { provider: 'Southwind', model: 'brisk-small' },
    ]);
    expect(result.current.sessionInfo.tokens).toEqual({ input: 1700, reasoning: 300, output: 100 });
    // The reply is unchanged by these events.
    expect(result.current.messages[1]?.parts).toEqual([
      { type: 'text', text: 'Here is a plan.', status: 'complete' },
    ]);
  });

  it('UIC-CHAT-12.17 times the replies, without the time an awaited approval waits for the reader', async () => {
    const clock = createClock();
    const { result, at, target } = renderController({}, clock.getNow);
    act(() => result.current.send({ text: 'Deploy it' }));
    clock.advance(2000);
    const decision = at().context.waitFor('c1');
    await push(
      at(),
      { type: 'tool-call', id: 'c1', name: 'deploy' },
      { type: 'approval-request', id: 'c1', await: true },
    );
    expect(result.current.sessionInfo.workMs).toBe(2000);
    expect(result.current.sessionInfo.workingSince).toBeUndefined();
    clock.advance(60_000);
    act(() => result.current.props.onApprove(target('c1')));
    await decision;
    await settle();
    clock.advance(3000);
    await push(at(), { type: 'finish' });
    expect(result.current.sessionInfo.workMs).toBe(5000);
    expect(result.current.sessionInfo.workingSince).toBeUndefined();
  });

  it('UIC-CHAT-12.17 puts stored details back, and starts them over on reset', async () => {
    const clock = createClock();
    const { result, at } = renderController({}, clock.getNow);
    const stored = {
      models: [{ model: 'atlas-large' }],
      workMs: 90_000,
      tokens: { input: 10, reasoning: 0, output: 5 },
    };
    act(() => result.current.setSessionInfo(stored));
    expect(result.current.sessionInfo).toEqual({ ...stored, workingSince: undefined });
    act(() => result.current.send({ text: 'Go on' }));
    clock.advance(1000);
    await push(at(), { type: 'tokens', output: 5 }, { type: 'finish' });
    expect(result.current.sessionInfo).toMatchObject({
      workMs: 91_000,
      tokens: { input: 10, reasoning: 0, output: 10 },
    });
    act(() => result.current.resetConversation());
    expect(result.current.sessionInfo).toEqual(emptySessionInfo);
  });

  it('UIC-CHAT-12.17 hands the chat its details only with showSessionInfo', () => {
    const { result: hidden } = renderController();
    expect(hidden.current.props.composer.sessionInfo).toBeUndefined();
    const { result: shown } = renderController({ showSessionInfo: true });
    expect(shown.current.props.composer.sessionInfo).toEqual(emptySessionInfo);
  });

  it('UIC-CHAT-12.17 leaves the reply unchanged on model and tokens', () => {
    const reply = { id: 'r', authorId: 'helper', createdAt: '2026-04-20T10:00:00.000Z', parts: [] };
    expect(reduceChatStream(reply, { type: 'model', model: 'atlas-large' })).toBe(reply);
    expect(reduceChatStream(reply, { type: 'tokens', input: 5 })).toBe(reply);
  });
});

/** Opens the composer's "+" menu and chooses Session info. */
async function openSessionInfo(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Add and more' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Session info' }));
}

describe('Chat session info menu item', () => {
  it('UIC-CHAT-3.17 shows the providers, models, work time and tokens from the "+" menu', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="en-US">
        <Chat
          participants={participants}
          currentUserId="ana"
          messages={[]}
          composer={{
            onSend: () => {},
            sessionInfo: {
              models: [
                { provider: 'Northwind', model: 'atlas-large' },
                { provider: 'Northwind', model: 'brisk-small' },
              ],
              workMs: 3_725_000,
              tokens: { input: 12_345, reasoning: 678, output: 910 },
            },
          }}
        />
      </UiProvider>,
    );
    await openSessionInfo(user);
    const dialog = screen.getByRole('dialog', { name: 'Session info' });
    expect(readRow(dialog, 'Provider')).toBe('Northwind');
    expect(readRow(dialog, 'Model')).toBe('atlas-large and brisk-small');
    expect(readRow(dialog, 'Model work time')).toBe('1 h 2 min 5 s');
    expect(readRow(dialog, 'Input tokens')).toBe('12,345');
    expect(readRow(dialog, 'Thinking tokens')).toBe('678');
    expect(readRow(dialog, 'Output tokens')).toBe('910');
  });

  it('UIC-CHAT-3.17 says what no reply reported, and has no item without sessionInfo', async () => {
    const user = userEvent.setup();
    const view = render(
      <Chat
        participants={participants}
        currentUserId="ana"
        messages={[]}
        composer={{ onSend: () => {}, sessionInfo: emptySessionInfo }}
      />,
    );
    await openSessionInfo(user);
    const dialog = screen.getByRole('dialog', { name: 'Session info' });
    expect(readRow(dialog, 'Provider')).toBe('Not reported');
    expect(readRow(dialog, 'Model')).toBe('Not reported');
    expect(readRow(dialog, 'Model work time')).toBe('0 s');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Session info' })).not.toBeInTheDocument();
    view.rerender(
      <Chat
        participants={participants}
        currentUserId="ana"
        messages={[]}
        composer={{ onSend: () => {} }}
      />,
    );
    // The chat adds no section of its own here, so no "+" menu either.
    expect(screen.queryByRole('button', { name: 'Add and more' })).not.toBeInTheDocument();
  });
});
