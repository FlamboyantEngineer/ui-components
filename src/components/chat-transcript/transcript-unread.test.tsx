import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, Fragment, StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import {
  getViewport,
  installTranscriptLayout,
  offsetInViewport,
  scrollViewport,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { ChatMessage, ChatTranscript } from './chat-transcript.js';

beforeEach(() => {
  installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
});

afterEach(() => {
  uninstallTranscriptLayout();
  vi.useRealTimers();
});

const ana = { name: 'Ana Lima' };

/** `count` messages from Ana, with a divider before the first unread one. */
function Thread({
  count,
  firstUnreadId,
  onRead,
}: {
  count: number;
  firstUnreadId?: string;
  onRead?: (id: string) => void;
}) {
  return (
    <ChatTranscript firstUnreadId={firstUnreadId} onRead={onRead}>
      {Array.from({ length: count }, (_, index) => {
        const id = `m${index + 1}`;
        return (
          <Fragment key={id}>
            {id === firstUnreadId ? <p>New messages</p> : null}
            <ChatMessage id={id} author={ana}>
              Message {index + 1}
            </ChatMessage>
          </Fragment>
        );
      })}
    </ChatTranscript>
  );
}

const article = (id: string) => htmlElement(document.getElementById(id));

function advance(milliseconds: number) {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
}

function scaleThread(viewport: HTMLElement, factor: number) {
  Object.defineProperty(viewport, 'offsetHeight', { value: viewport.clientHeight });
  for (const element of [viewport, ...screen.getAllByRole('article')]) {
    const readRect = element.getBoundingClientRect.bind(element);
    vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => {
      const { x, y, width, height } = readRect();
      return new DOMRect(x * factor, y * factor, width * factor, height * factor);
    });
  }
}

describe('ChatTranscript unread', () => {
  it('UIC-CHAT-TRANSCRIPT-4.4 counts the messages that arrive while the reader is away', () => {
    const { rerender } = render(<Thread count={10} />);
    const viewport = getViewport();
    rerender(<Thread count={11} />);
    scrollViewport(viewport, 0);
    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeInTheDocument();
    rerender(<Thread count={12} />);
    expect(screen.getByRole('button', { name: '1 new message' })).toBeInTheDocument();
    rerender(<Thread count={14} />);
    expect(screen.getByRole('button', { name: '3 new messages' })).toBeInTheDocument();
    scrollViewport(viewport, viewport.scrollHeight);
    expect(screen.queryByRole('button', { name: /new message/ })).not.toBeInTheDocument();
    scrollViewport(viewport, 0);
    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-4.5 shows the unread bar while the first unread message is above and jumps to it', async () => {
    const user = userEvent.setup();
    const { container } = render(<Thread count={30} firstUnreadId="m19" />);
    const viewport = getViewport();
    const jump = screen.getByRole('button', { name: 'Jump' });
    expect(container.querySelector('.ui-chat-transcript__unread')).toHaveTextContent('12 unread');
    expect(jump).toHaveAccessibleDescription('12 unread');
    expectHooksMatchSpec(container, 'CHAT-TRANSCRIPT', { slots: ['unread'] });
    await user.click(jump);
    expect(article('m19')).toHaveFocus();
    expect(viewport.scrollTop).toBe(900);
    expect(offsetInViewport(article('m19'))).toBe(20);
    expect(screen.queryByRole('button', { name: 'Jump' })).not.toBeInTheDocument();
    scrollViewport(viewport, viewport.scrollHeight);
    expect(screen.getByRole('button', { name: 'Jump' })).toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-4.5 shows no bar without a first unread message or when it is in view', () => {
    const { rerender } = render(<Thread count={30} />);
    expect(screen.queryByRole('button', { name: 'Jump' })).not.toBeInTheDocument();
    rerender(<Thread count={30} firstUnreadId="m29" />);
    expect(screen.queryByRole('button', { name: 'Jump' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-4.5 leaves the unread bar hidden while the first unread message is partly visible at half scale', () => {
    render(<Thread count={10} firstUnreadId="m5" />);
    const viewport = getViewport();
    scaleThread(viewport, 0.5);
    scrollViewport(viewport, 250);
    expect(screen.queryByRole('button', { name: 'Jump' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 checks both rows when a divider straddles the viewport centre', () => {
    vi.useFakeTimers();
    installTranscriptLayout({ viewportHeight: 200, messageHeight: 300, textHeight: 20 });
    const onRead = vi.fn();
    const { rerender } = render(<Thread count={2} firstUnreadId="m2" />);
    const viewport = getViewport();
    scrollViewport(viewport, 210);
    rerender(<Thread count={2} firstUnreadId="m2" onRead={onRead} />);
    advance(500);
    expect(onRead).not.toHaveBeenCalled();
    scrollViewport(viewport, 200);
    advance(500);
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m1');
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 keeps the read boundary across removal and cancels a withdrawn receipt', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const { rerender } = render(<Thread count={7} onRead={onRead} />);
    advance(500);
    rerender(<Thread count={6} onRead={onRead} />);
    advance(500);
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m7');
    rerender(<Thread count={8} onRead={onRead} />);
    advance(400);
    rerender(<Thread count={6} onRead={onRead} />);
    advance(500);
    expect(onRead).toHaveBeenCalledTimes(1);
    rerender(<Thread count={9} onRead={onRead} />);
    advance(500);
    expect(onRead.mock.calls).toEqual([['m7'], ['m9']]);
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 cancels on opt-out and starts a full delay for stationary messages on opt-in', () => {
    vi.useFakeTimers();
    const before = vi.fn();
    const after = vi.fn();
    const { rerender } = render(<Thread count={10} onRead={before} />);
    advance(150);
    rerender(<Thread count={10} />);
    advance(500);
    expect(before).not.toHaveBeenCalled();

    rerender(<Thread count={10} onRead={after} />);
    advance(499);
    expect(after).not.toHaveBeenCalled();
    advance(1);
    expect(after).toHaveBeenCalledExactlyOnceWith('m10');
    rerender(<Thread count={10} />);
    rerender(<Thread count={10} onRead={after} />);
    advance(500);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 reports through the latest handler without restarting the delay', () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<Thread count={10} onRead={first} />);
    advance(400);
    rerender(<Thread count={10} onRead={latest} />);
    advance(100);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledExactlyOnceWith('m10');
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 resumes unreported reads after Activity but never repeats a receipt', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const thread = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <Thread count={10} onRead={onRead} />
      </Activity>
    );
    const { rerender } = render(thread('visible'));
    advance(190);
    rerender(thread('hidden'));
    advance(680);
    expect(onRead).not.toHaveBeenCalled();
    rerender(thread('visible'));
    advance(499);
    expect(onRead).not.toHaveBeenCalled();
    advance(1);
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m10');
    rerender(thread('hidden'));
    rerender(thread('visible'));
    advance(500);
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 reports nothing while the page is hidden, and starts the delay afresh once it shows', () => {
    vi.useFakeTimers();
    let visibility: DocumentVisibilityState = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    const setVisibility = (next: DocumentVisibilityState) => {
      visibility = next;
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    };
    const onRead = vi.fn();
    const { rerender } = render(<Thread count={2} onRead={onRead} />);
    advance(400);
    setVisibility('hidden');
    advance(5000);
    expect(onRead).not.toHaveBeenCalled();
    rerender(<Thread count={3} onRead={onRead} />);
    act(() => article('m3').focus());
    advance(5000);
    expect(onRead).not.toHaveBeenCalled();
    setVisibility('visible');
    advance(499);
    expect(onRead).not.toHaveBeenCalled();
    advance(1);
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m3');
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 reports the initial message once under Strict Mode', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    render(
      <StrictMode>
        <Thread count={10} onRead={onRead} />
      </StrictMode>,
    );
    advance(500);
    expect(onRead).toHaveBeenCalledExactlyOnceWith('m10');
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 reports the last message when half of it is visible at double scale', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const { rerender } = render(<Thread count={10} />);
    const viewport = getViewport();
    scaleThread(viewport, 2);
    scrollViewport(viewport, 125);
    rerender(<Thread count={10} onRead={onRead} />);
    scrollViewport(viewport, 126);
    advance(500);
    expect(onRead).toHaveBeenLastCalledWith('m7');
  });

  it('UIC-CHAT-TRANSCRIPT-4.6 reports the newest message seen or focused, once it settles', () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const { rerender } = render(<Thread count={10} onRead={onRead} />);
    const viewport = getViewport();
    advance(499);
    expect(onRead).not.toHaveBeenCalled();
    advance(1);
    expect(onRead).toHaveBeenLastCalledWith('m10');
    scrollViewport(viewport, 0);
    rerender(<Thread count={12} onRead={onRead} />);
    advance(1000);
    expect(onRead).toHaveBeenCalledTimes(1);
    act(() => article('m11').focus());
    advance(500);
    expect(onRead).toHaveBeenLastCalledWith('m11');
    scrollViewport(viewport, viewport.scrollHeight);
    advance(500);
    expect(onRead).toHaveBeenLastCalledWith('m12');
    expect(onRead).toHaveBeenCalledTimes(3);
  });

  it('UIC-CHAT-TRANSCRIPT-4.4 stops counting new messages the host takes out again', () => {
    const { rerender } = render(<Thread count={10} />);
    scrollViewport(getViewport(), 0);
    rerender(<Thread count={13} />);
    expect(screen.getByRole('button', { name: '3 new messages' })).toBeInTheDocument();
    rerender(<Thread count={11} />);
    expect(screen.getByRole('button', { name: '1 new message' })).toBeInTheDocument();
    rerender(<Thread count={10} />);
    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeInTheDocument();
  });
});
