import { act, render } from '@testing-library/react';
import { Activity } from 'react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import {
  getViewport,
  installTranscriptLayout,
  scrollViewport,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { ChatMessage, ChatTranscript } from './chat-transcript.js';

beforeEach(() => {
  installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
});

afterEach(() => {
  uninstallTranscriptLayout();
  vi.restoreAllMocks();
});

const ana = { name: 'Ana Lima' };

/** `count` messages from Ana, reporting the newest in view to `onViewChange`. */
function Thread({
  count,
  onViewChange,
  isInert = false,
}: {
  count: number;
  onViewChange: (id: string | undefined) => void;
  isInert?: boolean;
}) {
  return (
    <ChatTranscript onViewChange={onViewChange} isTranscriptInert={isInert}>
      {Array.from({ length: count }, (_, index) => (
        <ChatMessage key={index} id={`m${index + 1}`} author={ana}>
          Message {index + 1}
        </ChatMessage>
      ))}
    </ChatTranscript>
  );
}

/** The last id `onViewChange` heard, `undefined` included. */
type ViewHandler = (id: string | undefined) => void;
const lastReport = (onViewChange: Mock<ViewHandler>) => onViewChange.mock.lastCall?.[0];

describe('ChatTranscript view reports', () => {
  it('UIC-CHAT-TRANSCRIPT-4.7 reports the newest message in view at once, as it changes', () => {
    const onViewChange = vi.fn<ViewHandler>();
    const { rerender } = render(<Thread count={8} onViewChange={onViewChange} />);
    expect(lastReport(onViewChange)).toBe('m8');
    const calls = onViewChange.mock.calls.length;
    scrollViewport(getViewport(), 0);
    expect(lastReport(onViewChange)).toBe('m4');
    scrollViewport(getViewport(), 0);
    expect(onViewChange).toHaveBeenCalledTimes(calls + 1);
    rerender(<Thread count={9} onViewChange={onViewChange} />);
    scrollViewport(getViewport(), 250);
    expect(lastReport(onViewChange)).toBe('m9');
  });

  it('UIC-CHAT-TRANSCRIPT-4.7 reports nothing in view while hidden, inert or the page is hidden', () => {
    const onViewChange = vi.fn<ViewHandler>();
    const thread = (mode: 'visible' | 'hidden', isInert = false) => (
      <Activity mode={mode}>
        <Thread count={6} onViewChange={onViewChange} isInert={isInert} />
      </Activity>
    );
    const { rerender, unmount } = render(thread('visible'));
    expect(lastReport(onViewChange)).toBe('m6');
    rerender(thread('hidden'));
    expect(onViewChange).toHaveBeenLastCalledWith(undefined);
    rerender(thread('visible'));
    expect(lastReport(onViewChange)).toBe('m6');
    rerender(thread('visible', true));
    expect(onViewChange).toHaveBeenLastCalledWith(undefined);
    rerender(thread('visible'));
    expect(lastReport(onViewChange)).toBe('m6');
    let visibility: DocumentVisibilityState = 'hidden';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onViewChange).toHaveBeenLastCalledWith(undefined);
    visibility = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(lastReport(onViewChange)).toBe('m6');
    unmount();
    expect(onViewChange).toHaveBeenLastCalledWith(undefined);
  });
});
