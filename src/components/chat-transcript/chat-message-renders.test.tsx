import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import {
  installTranscriptLayout,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { ChatMessage, ChatTranscript } from './chat-transcript.js';

const ana = { name: 'Ana' };
const ben = { name: 'Ben' };
const getNow = () => new Date('2026-04-20T10:30:00');

beforeEach(() => installTranscriptLayout({ viewportHeight: 100, messageHeight: 100 }));

afterEach(uninstallTranscriptLayout);

/** A conversation of plain texts, each in a message whose props keep their identity. */
const transcript = (texts: readonly string[], highlighted?: string) => (
  <ChatTranscript aria-label="Kitchen" highlightedMessageId={highlighted}>
    {texts.map((text, index) => (
      <ChatMessage
        key={index}
        id={`m${index}`}
        author={index % 2 ? ana : ben}
        time="2026-04-20T10:00:00"
        getNow={getNow}
      >
        {text}
      </ChatMessage>
    ))}
  </ChatTranscript>
);

const texts = Array.from({ length: 6 }, (_, index) => `Message ${index}`);

describe('ChatMessage renders (UIC-CHAT-TRANSCRIPT-2.15)', () => {
  it('UIC-CHAT-TRANSCRIPT-2.15 draws only the message a streamed token changes', async () => {
    const { rerender } = render(transcript(texts));
    const { drawn } = await countCommits(() =>
      rerender(transcript([...texts.slice(0, -1), 'Message 5, and more'])),
    );
    expect(drawn.ChatMessage).toBe(1);
    expect(screen.getByText('Message 5, and more')).toBeInTheDocument();
  });

  it('UIC-CHAT-TRANSCRIPT-2.15 counts a new message without drawing the others again', async () => {
    const { rerender } = render(transcript(texts));
    const first = screen.getByText('Message 0').closest('article');
    expect(first).toHaveAttribute('aria-setsize', '6');
    const { drawn, mounted } = await countCommits(() =>
      rerender(transcript([...texts, 'Message 6'])),
    );
    expect(first).toHaveAttribute('aria-setsize', '7');
    expect(mounted.ChatMessage).toBe(1);
    expect(drawn.ChatMessage ?? 0).toBe(0);
    expect(drawn.ChatMessageMain ?? 0).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-2.15 marks a highlighted message without drawing its content again', async () => {
    // Focus stays in a field the reader types in, so the message shows the highlight alone.
    render(<input aria-label="Find" />);
    act(() => screen.getByRole('textbox', { name: 'Find' }).focus());
    const { rerender } = render(transcript(texts));
    const { drawn } = await countCommits(() => rerender(transcript(texts, 'm2')));
    expect(screen.getByText('Message 2').closest('article')).toHaveAttribute(
      'data-highlighted',
      'true',
    );
    expect(drawn.ChatMessage ?? 0).toBe(0);
  });

  it('UIC-CHAT-TRANSCRIPT-2.15 keeps the caller ref beside the transcript’s', () => {
    const ref = vi.fn();
    render(
      <ChatTranscript aria-label="Kitchen">
        <ChatMessage ref={ref} id="m1" getNow={getNow}>
          Soup is on
        </ChatMessage>
      </ChatTranscript>,
    );
    const article = screen.getByRole('article');
    expect(ref).toHaveBeenCalledWith(article);
    expect(article).toHaveAttribute('aria-posinset', '1');
  });
});
