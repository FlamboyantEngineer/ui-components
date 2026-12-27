import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { stubReducedMotion } from '../../../test/match-media.js';
import {
  distanceToBottom,
  type FrameClock,
  getViewport,
  installTranscriptLayout,
  offsetInViewport,
  resizeContent,
  scrollViewport,
  stubFrameClock,
  type TranscriptLayout,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import {
  ChatMessage,
  type ChatMessageOrigin,
  ChatTranscript,
  type ChatTranscriptScrollMode,
} from './chat-transcript.js';

let layout: TranscriptLayout;
let clock: FrameClock;

beforeEach(() => {
  layout = installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
  clock = stubFrameClock();
});

afterEach(() => {
  uninstallTranscriptLayout();
});

/** Six messages, then `extra` more: odd ones sent by the reader, even ones received. */
function Chat({
  extra = 0,
  mode = 'anchor',
  streaming = false,
  replying = false,
  stopped = false,
  steer = false,
}: {
  extra?: number;
  mode?: ChatTranscriptScrollMode;
  streaming?: boolean;
  /** A reply runs, as the chat's composer says while it waits. */
  replying?: boolean;
  /** The reply before the last message was stopped, as a steer stops it. */
  stopped?: boolean;
  /** The last message steers the running reply, which runs on after it. */
  steer?: boolean;
}) {
  const count = 6 + extra;
  return (
    <ChatTranscript scrollMode={mode} isReplying={replying}>
      {Array.from({ length: count }, (_, index) => {
        const origin: ChatMessageOrigin = index % 2 === 0 ? 'sent' : 'received';
        const isLast = index === count - 1;
        return (
          <ChatMessage
            key={index}
            id={`m${index + 1}`}
            origin={origin}
            isSteer={steer && isLast}
            status={
              isLast && streaming
                ? 'streaming'
                : stopped && index === count - 2
                  ? 'cancelled'
                  : 'complete'
            }
          >
            Message {index + 1}
          </ChatMessage>
        );
      })}
    </ChatTranscript>
  );
}

const article = (id: string) => htmlElement(document.getElementById(id));
const spacer = () => document.querySelector<HTMLElement>('.ui-chat-transcript__spacer');

describe('ChatTranscript anchor mode', () => {
  it('UIC-CHAT-TRANSCRIPT-1.5 keeps the reader’s sent message at the top while the reply fills in', () => {
    const { container, rerender } = render(<Chat />);
    const viewport = getViewport();
    expect(viewport.scrollTop).toBe(100);
    rerender(<Chat extra={1} />);
    clock.finish();
    expect(offsetInViewport(article('m7'))).toBe(0);
    expect(spacer()).toHaveStyle({ height: '150px' });
    expectHooksMatchSpec(container, 'CHAT-TRANSCRIPT', { slots: ['spacer'] });
    rerender(<Chat extra={2} streaming />);
    expect(offsetInViewport(article('m7'))).toBe(0);
    expect(spacer()).toHaveStyle({ height: '100px' });
    expect(screen.queryByRole('button', { name: 'Jump to latest' })).not.toBeInTheDocument();
    layout.heights.set('m8', 120);
    resizeContent();
    expect(offsetInViewport(article('m7'))).toBe(0);
    expect(spacer()).toHaveStyle({ height: '30px' });
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 follows the reply down once it fills the space below the anchor', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.finish();
    rerender(<Chat extra={2} streaming />);
    layout.heights.set('m8', 400);
    resizeContent();
    expect(spacer()).toHaveStyle({ height: '0px' });
    expect(distanceToBottom(viewport)).toBe(0);
    layout.heights.set('m8', 500);
    resizeContent();
    expect(distanceToBottom(viewport)).toBe(0);
    expect(screen.queryByRole('button', { name: 'Jump to latest' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 glides the sent message to the top, speeding up, then slowing to a stop', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    expect(viewport.scrollTop).toBe(100);
    const tops: number[] = [];
    while (clock.isWaiting()) {
      clock.advance(16);
      tops.push(viewport.scrollTop);
      // On its way to the sent message, the view is not away from the latest.
      if (clock.isWaiting()) {
        expect(screen.queryByRole('button', { name: 'Jump to latest' })).not.toBeInTheDocument();
      }
    }
    expect(tops.at(-1)).toBe(300);
    expect(offsetInViewport(article('m7'))).toBe(0);
    // About 292 ms for 200 px: some 18 frames, each moving down, never past the message.
    expect(tops.length).toBeGreaterThanOrEqual(17);
    const steps = tops.map((top, index) => top - (tops[index - 1] ?? 100));
    expect(steps.every((step) => step >= 0)).toBe(true);
    const middle = steps[Math.floor(steps.length / 2)] ?? 0;
    expect(middle).toBeGreaterThan(steps[1] ?? 0);
    expect(middle).toBeGreaterThan(steps.at(-2) ?? 0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 jumps to the sent message for a reader who asks for reduced motion', () => {
    stubReducedMotion();
    const { rerender } = render(<Chat />);
    rerender(<Chat extra={1} />);
    expect(clock.isWaiting()).toBe(false);
    expect(offsetInViewport(article('m7'))).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 stops the glide where the reader’s own wheel finds it', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.advance(64);
    fireEvent.wheel(viewport, { deltaY: -40 });
    const stopped = viewport.scrollTop;
    scrollViewport(viewport, stopped - 40);
    clock.finish();
    expect(viewport.scrollTop).toBe(stopped - 40);
    expect(stopped).toBeGreaterThan(100);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 leaves the view where it is for a steer, but glides a queued message', () => {
    const { rerender } = render(<Chat extra={1} />);
    const viewport = getViewport();
    clock.finish();
    rerender(<Chat extra={2} streaming replying />);
    // The reply stops and the steer goes out in the same commit: it joins the end of the view
    // that follows the reply, rather than gliding to the top.
    rerender(<Chat extra={3} replying stopped />);
    expect(clock.isWaiting()).toBe(false);
    expect(distanceToBottom(viewport)).toBe(0);
    expect(offsetInViewport(article('m9'))).toBe(150);
    rerender(<Chat extra={4} streaming replying />);
    // A queued message goes out once the reply finished.
    rerender(<Chat extra={5} replying />);
    clock.finish();
    expect(offsetInViewport(article('m11'))).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 leaves the view where it is for a steer the running reply takes', () => {
    const { rerender } = render(<Chat extra={1} />);
    const viewport = getViewport();
    clock.finish();
    rerender(<Chat extra={2} streaming replying />);
    // The reply before it completes as the steer goes in, and the reply runs on after it.
    rerender(<Chat extra={3} replying steer />);
    expect(clock.isWaiting()).toBe(false);
    expect(distanceToBottom(viewport)).toBe(0);
    expect(offsetInViewport(article('m9'))).toBe(150);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 releases the reserved space when a sent prompt rolls back', () => {
    const { rerender } = render(<Chat extra={2} />);
    const viewport = getViewport();
    rerender(<Chat extra={3} />);
    expect(viewport.scrollHeight).toBe(600);
    rerender(<Chat extra={2} />);
    expect(viewport.scrollHeight).toBe(400);
    expect(distanceToBottom(viewport)).toBe(0);
  });

  it.each(['follow', 'anchor'] as const)(
    'UIC-CHAT-TRANSCRIPT-1.2 UIC-CHAT-TRANSCRIPT-1.5 respects one pixel of scroll before growth in %s mode',
    (mode) => {
      const { rerender } = render(<Chat mode={mode} />);
      rerender(<Chat mode={mode} extra={2} streaming />);
      const viewport = getViewport();
      const top = viewport.scrollTop - 1;
      scrollViewport(viewport, top);
      layout.heights.set('m8', 200);
      resizeContent();
      expect(viewport.scrollTop).toBe(top);
    },
  );

  it('UIC-CHAT-TRANSCRIPT-1.5 stops anchoring once the reader scrolls away, keeping only the space in view', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.finish();
    rerender(<Chat extra={2} streaming />);
    scrollViewport(viewport, 280);
    // Scrolling down now ends where the space in view ends, not at the anchor.
    expect(spacer()).toHaveStyle({ height: '80px' });
    expect(viewport.scrollHeight - viewport.clientHeight).toBe(280);
    layout.heights.set('m8', 120);
    resizeContent();
    expect(viewport.scrollTop).toBe(280);
    expect(offsetInViewport(article('m7'))).toBe(20);
    expect(spacer()).toHaveStyle({ height: '10px' });
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 keeps a scroll the reader made before its event arrived', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.finish();
    rerender(<Chat extra={2} streaming />);
    viewport.scrollTop = 280;
    layout.heights.set('m8', 120);
    resizeContent();
    expect(offsetInViewport(article('m7'))).toBe(20);
  });

  it('UIC-CHAT-TRANSCRIPT-1.2 follows once the reader scrolls back to the end of a growing reply', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.finish();
    rerender(<Chat extra={2} streaming />);
    const anchored = viewport.scrollTop;
    scrollViewport(viewport, anchored - 40);
    // The space below the reply is gone, so the reader cannot scroll back down into it.
    scrollViewport(viewport, anchored);
    expect(viewport.scrollTop).toBe(anchored - 40);
    layout.heights.set('m8', 400);
    resizeContent();
    expect(viewport.scrollTop).toBe(anchored - 40);
    scrollViewport(viewport, viewport.scrollHeight);
    layout.heights.set('m8', 500);
    resizeContent();
    expect(distanceToBottom(viewport)).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 drops the anchor and the spacer in follow mode', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.finish();
    rerender(<Chat extra={1} mode="follow" />);
    expect(spacer()).toBeNull();
    expect(distanceToBottom(viewport)).toBe(0);
    rerender(<Chat extra={2} mode="follow" />);
    expect(distanceToBottom(viewport)).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.2 follows again when the reader sends a message while away', () => {
    const { rerender } = render(<Chat mode="follow" />);
    const viewport = getViewport();
    scrollViewport(viewport, 0);
    rerender(<Chat extra={1} mode="follow" />);
    expect(viewport.scrollTop).toBe(150);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 holds the place where a press stops the glide while the reply grows', () => {
    const { rerender } = render(<Chat />);
    const viewport = getViewport();
    rerender(<Chat extra={1} />);
    clock.advance(96);
    const stopped = viewport.scrollTop;
    expect(stopped).toBeGreaterThan(100);
    // eslint-disable-next-line testing-library/prefer-user-event -- the press must land mid-glide, and user-event waits between its events
    fireEvent.pointerDown(viewport);
    clock.finish();
    rerender(<Chat extra={2} streaming />);
    layout.heights.set('m8', 300);
    resizeContent();
    expect(viewport.scrollTop).toBe(stopped);
    expect(screen.getByRole('button', { name: /new message|Jump to latest/ })).toBeInTheDocument();
  });
});

const rows = (last: string, extra: readonly string[] = []) => (
  <ChatTranscript scrollMode="anchor">
    {['a', 'b', 'c', 'd', 'e', 'f', last, ...extra].map((id) => (
      <ChatMessage key={id} id={id} origin={id === last ? 'sent' : 'received'}>
        Message {id}
      </ChatMessage>
    ))}
  </ChatTranscript>
);

const ids = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => `n${from + index}`);

const rowsOf = (all: readonly string[], sent?: string) => (
  <ChatTranscript scrollMode="anchor">
    {all.map((id) => (
      <ChatMessage key={id} id={id} origin={id === sent ? 'sent' : 'received'}>
        Message {id}
      </ChatMessage>
    ))}
  </ChatTranscript>
);

describe('ChatTranscript stopped glide', () => {
  it.each([['the wheel that stops the glide'], ['a wheel after the press that stops it']])(
    'UIC-CHAT-TRANSCRIPT-1.2 UIC-CHAT-TRANSCRIPT-1.5 follows the reply again after scrolling down at the end: %s',
    (how) => {
      const { rerender } = render(<Chat />);
      const viewport = getViewport();
      rerender(<Chat extra={1} />);
      clock.advance(208);
      // eslint-disable-next-line testing-library/prefer-user-event -- the press must land mid-glide, and user-event waits between its events
      if (how.includes('press')) fireEvent.pointerDown(viewport);
      else expect(clock.isWaiting()).toBe(true);
      fireEvent.wheel(viewport, { deltaY: 100 });
      expect(distanceToBottom(viewport)).toBe(0);
      clock.finish();
      rerender(<Chat extra={2} streaming />);
      layout.heights.set('m8', 300);
      resizeContent();
      expect(distanceToBottom(viewport)).toBe(0);
    },
  );
});

describe('ChatTranscript wheel at the end', () => {
  it('UIC-CHAT-TRANSCRIPT-1.2 keeps following when a wheel down at the end only rounds the view up a pixel', () => {
    const { rerender } = render(<Chat mode="follow" extra={1} />);
    const viewport = getViewport();
    const end = viewport.scrollTop;
    // Chromium moves the view to its own fractional end, which reads a pixel higher.
    fireEvent.wheel(viewport, { deltaY: 100 });
    scrollViewport(viewport, end - 1);
    rerender(<Chat mode="follow" extra={2} />);
    expect(distanceToBottom(viewport)).toBe(0);
    // The same pixel without that wheel is the reader's own step up.
    scrollViewport(viewport, viewport.scrollTop - 1);
    layout.heights.set('m8', 100);
    resizeContent();
    expect(distanceToBottom(viewport)).toBe(51);
  });

  it('UIC-CHAT-TRANSCRIPT-1.2 keeps following when its own late scroll event comes between the wheel and its pixel', () => {
    const { rerender } = render(<Chat mode="follow" extra={1} />);
    const viewport = getViewport();
    const end = viewport.scrollTop;
    fireEvent.wheel(viewport, { deltaY: 100 });
    // The keeper's last scroll to the end is heard only now, the view still where it left it.
    fireEvent.scroll(viewport);
    scrollViewport(viewport, end - 1);
    rerender(<Chat mode="follow" extra={2} />);
    expect(distanceToBottom(viewport)).toBe(0);
  });
});

const onlyRows = (ids: readonly string[], conversationId?: string) => (
  <ChatTranscript scrollMode="anchor" conversationId={conversationId}>
    {ids.map((id, index) => (
      <ChatMessage
        key={id}
        id={id}
        origin={index === 0 ? 'sent' : 'received'}
        author={{ name: index === 0 ? 'Ada' : 'Helper' }}
      >
        Message {id}
      </ChatMessage>
    ))}
  </ChatTranscript>
);

describe('ChatTranscript sent message ids', () => {
  it('UIC-CHAT-TRANSCRIPT-1.5 keeps a sent message at the top when its temporary id is replaced', () => {
    const { rerender } = render(rows('f'));
    rerender(rows('temporary'));
    clock.finish();
    expect(offsetInViewport(article('temporary'))).toBe(0);
    rerender(rows('stored', ['reply']));
    expect(offsetInViewport(article('stored'))).toBe(0);
    expect(clock.isWaiting()).toBe(false);
    expect(spacer()).toHaveStyle({ height: '100px' });
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 leaves a reader who scrolled away in place when a sent message’s id is replaced', () => {
    const { rerender } = render(rows('f'));
    const viewport = getViewport();
    rerender(rows('temporary'));
    clock.finish();
    scrollViewport(viewport, 40);
    rerender(rows('stored'));
    clock.finish();
    expect(viewport.scrollTop).toBe(40);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 glides on from where it is when older messages load above', () => {
    const { rerender } = render(rowsOf(ids(10, 18)));
    rerender(rowsOf(ids(10, 19), 'n18'));
    clock.advance(160);
    const offset = offsetInViewport(article('n18'));
    expect(offset).toBeGreaterThan(0);
    rerender(rowsOf(ids(0, 19), 'n18'));
    expect(offsetInViewport(article('n18'))).toBe(offset);
    clock.advance(16);
    expect(offsetInViewport(article('n18'))).toBeLessThan(offset);
    expect(offsetInViewport(article('n18'))).toBeGreaterThan(0);
    clock.finish();
    expect(offsetInViewport(article('n18'))).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 keeps the only message, sent just now, in place when its id is replaced in a named conversation', () => {
    layout.heights.set('temporary', 300);
    layout.heights.set('stored', 300);
    const { rerender } = render(onlyRows([], 'notes'));
    rerender(onlyRows(['temporary'], 'notes'));
    clock.finish();
    expect(offsetInViewport(article('temporary'))).toBe(0);
    rerender(onlyRows(['stored'], 'notes'));
    expect(offsetInViewport(article('stored'))).toBe(0);
    expect(clock.isWaiting()).toBe(false);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 UIC-CHAT-TRANSCRIPT-3.6 announces the reply that comes with the new id of the only message', () => {
    const { rerender } = render(onlyRows([], 'notes'));
    rerender(onlyRows(['temporary'], 'notes'));
    clock.finish();
    rerender(onlyRows(['stored', 'reply'], 'notes'));
    expect(offsetInViewport(article('stored'))).toBe(0);
    expect(spacer()).toHaveStyle({ height: '100px' });
    expect(screen.getByRole('status')).toHaveTextContent('Helper');
  });

  it.each([
    ['without a conversationId', undefined, undefined],
    ['with another conversationId', 'notes', 'plans'],
  ])(
    'UIC-CHAT-TRANSCRIPT-1.5 UIC-CHAT-TRANSCRIPT-3.7 shows the end of another conversation %s',
    (_, first, second) => {
      layout.heights.set('stored', 300);
      const { rerender } = render(onlyRows([], first));
      rerender(onlyRows(['temporary'], first));
      clock.finish();
      rerender(onlyRows(['stored', 'reply'], second));
      expect(distanceToBottom(getViewport())).toBe(0);
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    },
  );
});
