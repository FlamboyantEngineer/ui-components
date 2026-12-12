import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { article, assistantPeople, message, TestChat } from '../../../test/chat-fixtures.js';
import type { ChatPart, ChatToolCallPart } from './chat-parts.js';

afterEach(() => {
  vi.useRealTimers();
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
  rerender(thread([request]));
  expect(article('answer')).not.toHaveAttribute('aria-busy');
  expect(announcement).toHaveTextContent(/^Allow “Check departures”\?$/);
  await user.click(screen.getByRole('button', { name: 'Approve' }));
  expect(approve).toHaveBeenCalledTimes(1);
  rerender(thread([running]));
  expect(article('answer')).toHaveAttribute('aria-busy', 'true');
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
