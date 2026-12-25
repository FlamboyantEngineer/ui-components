import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubReducedMotion } from '../../../test/match-media.js';
import {
  distanceToBottom,
  getViewport,
  installTranscriptLayout,
  offsetInViewport,
  resizeContent,
  scrollViewport,
  type TranscriptLayout,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import { ChatMessage, ChatTranscript, type ChatTranscriptProps } from './chat-transcript.js';

let layout: TranscriptLayout;

beforeEach(() => {
  layout = installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
  stubReducedMotion();
});

afterEach(() => {
  uninstallTranscriptLayout();
});

/** As a tab panel does: every box reads 0, and the resize observers hear of it. */
function hide() {
  Object.assign(layout, { viewportHeight: 0, messageHeight: 0, textHeight: 0 });
  resizeContent();
}

function show() {
  Object.assign(layout, { viewportHeight: 200, messageHeight: 50, textHeight: 20 });
  resizeContent();
}

function History({ last, sent, ...props }: { last: number; sent?: number } & ChatTranscriptProps) {
  return (
    <ChatTranscript virtualized {...props}>
      {Array.from({ length: last }, (_, index) => (
        <ChatMessage
          key={index}
          id={`m${index + 1}`}
          origin={index + 1 === sent ? 'sent' : 'received'}
        >
          Message {index + 1}
        </ChatMessage>
      ))}
    </ChatTranscript>
  );
}

function firstInView() {
  const first = [...document.querySelectorAll('article')].find((article) => {
    const top = offsetInViewport(article);
    return top + 50 > 0 && top < 200;
  });
  return first ? { id: first.id, offset: offsetInViewport(first) } : null;
}

describe('ChatTranscript hidden and shown again', () => {
  it('UIC-CHAT-TRANSCRIPT-4.2 shows the reader the messages they were at, whatever arrived meanwhile', () => {
    const onLoadOlder = vi.fn();
    const props = { hasOlder: true, onLoadOlder };
    const { rerender } = render(<History last={300} {...props} />);
    scrollViewport(getViewport(), 6000);
    const before = firstInView();
    expect(before).not.toBeNull();
    hide();
    rerender(<History last={305} {...props} />);
    resizeContent();
    show();
    expect(firstInView()).toEqual(before);
    expect(onLoadOlder).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-TRANSCRIPT-4.2 follows the latest message when the view was at the bottom', () => {
    const { rerender } = render(<History last={300} />);
    const viewport = getViewport();
    expect(distanceToBottom(viewport)).toBe(0);
    hide();
    rerender(<History last={340} />);
    resizeContent();
    show();
    expect(distanceToBottom(viewport)).toBe(0);
    expect(offsetInViewport(requireDefined(document.getElementById('m340')))).toBe(150);
  });

  it('UIC-CHAT-TRANSCRIPT-4.2 keeps the anchored message at the top', () => {
    const { rerender } = render(<History last={300} scrollMode="anchor" />);
    rerender(<History last={301} sent={301} scrollMode="anchor" />);
    expect(offsetInViewport(requireDefined(document.getElementById('m301')))).toBe(0);
    hide();
    rerender(<History last={302} sent={301} scrollMode="anchor" />);
    resizeContent();
    show();
    expect(offsetInViewport(requireDefined(document.getElementById('m301')))).toBe(0);
  });
});
