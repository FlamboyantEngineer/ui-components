import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import {
  getViewport,
  installTranscriptLayout,
  scrollViewport,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { ChatMessage, ChatTranscript, type ChatTranscriptProps } from './chat-transcript.js';

beforeEach(() => {
  installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
});

afterEach(() => {
  uninstallTranscriptLayout();
  vi.useRealTimers();
});

function Thread({ children, ...props }: ChatTranscriptProps) {
  return (
    <ChatTranscript firstUnreadId="m1" virtualized {...props}>
      {Array.from({ length: 60 }, (_, index) => (
        <ChatMessage key={index} id={`m${index + 1}`}>
          Message {index + 1}
        </ChatMessage>
      ))}
      {children}
    </ChatTranscript>
  );
}

describe('ChatTranscript overlay', () => {
  it('UIC-CHAT-TRANSCRIPT-1.8 keeps the virtualized log, place and arrivals while blocking interaction', async () => {
    const user = userEvent.setup();
    const stop = vi.fn();
    const overlay = (
      <button type="button" onClick={stop}>
        Stop
      </button>
    );
    const { container, rerender } = render(<Thread />);
    const viewport = getViewport();
    scrollViewport(viewport, 1500);
    expect(screen.getByRole('button', { name: 'Jump' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeVisible();

    rerender(<Thread isTranscriptInert transcriptOverlay={overlay} />);
    expect(viewport).toHaveAttribute('inert');
    expect(container.querySelector('.ui-chat-transcript')).toHaveAttribute('data-inert', 'true');
    expectHooksMatchSpec(container, 'CHAT-TRANSCRIPT', { slots: ['overlay', 'feed'] });
    expect(screen.queryByRole('button', { name: /Jump/ })).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Stop' });
    expect(button.closest('[inert]')).toBeNull();
    await user.click(button);
    expect(stop).toHaveBeenCalledOnce();

    const reply = (
      <ChatMessage key="reply" id="reply">
        Finished
      </ChatMessage>
    );
    rerender(
      <Thread isTranscriptInert transcriptOverlay={overlay}>
        <ChatMessage key="reply" id="reply" status="streaming">
          Working
        </ChatMessage>
      </Thread>,
    );
    expect(screen.getByText('Working')).toBeInTheDocument();
    rerender(
      <Thread isTranscriptInert transcriptOverlay={overlay}>
        {reply}
      </Thread>,
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(viewport.scrollTop).toBe(1500);
    rerender(<Thread>{reply}</Thread>);
    expect(button).not.toBeInTheDocument();
    expect(getViewport()).toBe(viewport);
    expect(viewport).not.toHaveAttribute('inert');
    expect(viewport.scrollTop).toBe(1500);
    expect(screen.getByRole('status')).toHaveTextContent('New message: Finished');
    expect(screen.getByRole('button', { name: '1 new message' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Jump' })).toBeVisible();
    expect(screen.getAllByRole('article').length).toBeLessThan(40);
  });

  it('UIC-CHAT-TRANSCRIPT-1.8 defers a stream that finishes as the transcript becomes inert', () => {
    const { rerender } = render(<Thread />);
    rerender(
      <Thread>
        <ChatMessage id="reply" status="streaming">
          Working
        </ChatMessage>
      </Thread>,
    );
    const reply = <ChatMessage id="reply">Finished</ChatMessage>;
    rerender(<Thread isTranscriptInert>{reply}</Thread>);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<Thread>{reply}</Thread>);
    expect(screen.getByRole('status')).toHaveTextContent('New message: Finished');
  });

  it('UIC-CHAT-TRANSCRIPT-1.8 permits an overlay without blocking and holds focus only inside the blocked log', async () => {
    const user = userEvent.setup();
    const overlay = <button type="button">More</button>;
    const { container, rerender } = render(<Thread transcriptOverlay={overlay} />);
    const transcript = container.querySelector('.ui-chat-transcript');
    expect(getViewport()).not.toHaveAttribute('inert');
    expect(screen.getByRole('button', { name: 'More' })).toBeVisible();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Jump' })).toHaveFocus();
    await user.tab();
    const last = screen.getAllByRole('article').at(-1);
    expect(last).toHaveFocus();
    rerender(<Thread isTranscriptInert />);
    expect(transcript).toHaveFocus();
    expect(container.querySelector('.ui-chat-transcript__overlay')).toBeNull();
    rerender(<Thread />);
    expect(last).toHaveFocus();
  });

  it('UIC-CHAT-TRANSCRIPT-1.8 hands focus on when suspension removes a focused jump control', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<Thread />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Jump' })).toHaveFocus();
    rerender(<Thread isTranscriptInert transcriptOverlay={<button type="button">Stop</button>} />);
    expect(container.querySelector('.ui-chat-transcript')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
  });

  it('UIC-CHAT-TRANSCRIPT-1.8 pauses pending read receipts and drops old announcements on a conversation change', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const { rerender, unmount } = render(<Thread conversationId="old" onRead={onRead} />);
    rerender(
      <Thread conversationId="old" isTranscriptInert onRead={onRead}>
        <ChatMessage id="old-message">First thread</ChatMessage>
      </Thread>,
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onRead).not.toHaveBeenCalled();
    rerender(<Thread conversationId="new" isTranscriptInert onRead={onRead} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onRead).not.toHaveBeenCalled();
    rerender(<Thread conversationId="new" onRead={onRead} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m60');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<Thread conversationId="new" isTranscriptInert onRead={onRead} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
