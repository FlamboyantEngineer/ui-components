import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { article, assistantPeople, message, TestChat } from '../../../test/chat-fixtures.js';
import type { ChatPart, ChatToolCallPart } from './chat-parts.js';

const thread = (parts: ChatPart[], statusText?: string) => (
  <TestChat
    participants={assistantPeople}
    messages={[
      message('start', 'sam'),
      message('answer', 'helper', { status: 'streaming', parts, statusText }),
    ]}
    onApprove={vi.fn()}
  />
);

/** Lets the announcer's pause between two messages pass, under fake timers. */
const settle = () =>
  act(() => {
    vi.advanceTimersByTime(2000);
  });

it('UIC-CHAT-1.4 keeps the approval interactive and announces the eventual answer without controls', async () => {
  vi.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const approve = vi.fn();
  const request: ChatToolCallPart = {
    type: 'tool-call',
    id: 'schedule',
    name: 'read_schedule',
    label: 'Check departures',
    status: 'approval-requested',
    approval: { scopeLabel: 'this trip' },
  };
  const running: ChatToolCallPart = {
    ...request,
    status: 'running',
    approval: { decision: 'approved' },
  };
  const prompt = message('start', 'sam');
  const thread = (parts?: ChatPart[], status: 'streaming' | 'complete' = 'streaming') => (
    <TestChat
      participants={assistantPeople}
      messages={parts ? [prompt, message('answer', 'helper', { status, parts })] : [prompt]}
      onApprove={approve}
    />
  );
  const { container, rerender } = render(thread());
  const announcement = container.querySelector('.ui-chat-transcript__announcer');
  rerender(thread([]));
  expect(article('answer')).toHaveAttribute('aria-busy', 'true');
  expect(announcement).toHaveTextContent('Thinking…');
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  rerender(thread([request]));
  expect(article('answer')).not.toHaveAttribute('aria-busy');
  expect(announcement).toHaveTextContent(/^Allow “Check departures”\?$/);
  await user.click(screen.getByRole('button', { name: 'Approve' }));
  expect(approve).toHaveBeenCalledTimes(1);
  rerender(thread([running]));
  expect(article('answer')).toHaveAttribute('aria-busy', 'true');
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  rerender(
    thread(
      [
        { ...running, status: 'succeeded' },
        { type: 'text', text: 'The next ferry leaves at noon.' },
      ],
      'complete',
    ),
  );
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(announcement).toHaveTextContent(
    /^New message from Trip helper: The next ferry leaves at noon\.$/,
  );
});

it('UIC-CHAT-1.7 opens delayed history quietly and announces only a later live message', () => {
  const { container, rerender } = render(<TestChat messages={[]} isLoadingInitial />);
  const history = [message('one', 'ana'), message('two', 'ben')];
  rerender(<TestChat messages={history} />);
  const announcement = container.querySelector('.ui-chat-transcript__announcer');
  expect(announcement).toBeEmptyDOMElement();
  expect(article('two')).toBeInTheDocument();
  rerender(<TestChat messages={[...history, message('three', 'ana', { text: 'At the pier.' })]} />);
  expect(announcement).toHaveTextContent(/^New message from Ana Lopez: At the pier\.$/);
});

it('UIC-CHAT-10.2 UIC-CHAT-42.4 announces the status line and a decision outside the busy reply', () => {
  vi.useFakeTimers();
  const request: ChatToolCallPart = {
    type: 'tool-call',
    id: 'schedule',
    name: 'read_schedule',
    label: 'Check departures',
    status: 'approval-requested',
    approval: {},
  };
  const { container, rerender } = render(thread([]));
  const announcement = container.querySelector('.ui-chat-transcript__announcer');
  expect(announcement).toHaveTextContent('Thinking…');
  settle();
  rerender(thread([], 'Searching trains…'));
  expect(announcement).toHaveTextContent('Searching trains…');
  settle();
  rerender(thread([request]));
  settle();
  // The host sets the decision and runs the call in one update, which makes the reply busy.
  const approved = { ...request, status: 'running', approval: { decision: 'approved' } } as const;
  rerender(thread([approved]));
  expect(article('answer')).toHaveAttribute('aria-busy', 'true');
  expect(announcement).toHaveTextContent('Approved');
  expect(container.querySelector('[aria-busy="true"] [role="status"]')).toBeNull();
});
