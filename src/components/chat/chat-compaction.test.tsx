import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { ChatCompaction } from './chat-compaction.js';
import type { ChatCompactionStatus } from './chat-part.js';
import { ChatParts } from './chat-parts.js';

describe('ChatCompaction', () => {
  it('UIC-CHAT-47.1 UIC-CHAT-47.4 marks a completed compaction with its glyph and tokens', () => {
    const { container } = render(
      <ChatCompaction
        status="complete"
        tokensBefore={182_000}
        tokensAfter={24_000}
        className="extra"
        id="mark"
        data-part="compaction"
      />,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveClass('ui-chat-compaction', 'extra');
    expect(root).toHaveAttribute('id', 'mark');
    expect(root).toHaveAttribute('data-status', 'complete');
    expect(root.querySelector('.ui-chat-compaction__glyph')).toHaveAttribute(
      'data-glyph',
      'compaction',
    );
    expect(root.querySelector('.ui-chat-compaction__text')).toHaveTextContent(
      'Conversation compacted · 182K to 24K tokens',
    );
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-compaction__glyph', 'ui-chat-compaction__text'],
      callerAttributes: ['data-part'],
    });
  });

  it.each([
    ['complete', 'compaction', 'Conversation compacted'],
    ['stopped', 'stop', 'Compaction stopped'],
    ['failed', 'warning', 'The conversation could not be compacted'],
  ] as const)(
    'UIC-CHAT-47.1 shows a %s compaction with its glyph and words',
    (status, glyph, words) => {
      const { container } = render(<ChatCompaction status={status} tokensBefore={5000} />);
      expect(container.querySelector('.ui-chat-compaction__glyph')).toHaveAttribute(
        'data-glyph',
        glyph,
      );
      expect(screen.getByRole('status')).toHaveTextContent(words);
    },
  );

  it('UIC-CHAT-47.1 UIC-CHAT-47.2 shows a running compaction busy, with a spinner', () => {
    const { container } = render(<ChatCompaction status="running" />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveTextContent('Compacting the conversation…');
    expect(container.querySelector('.ui-chat-compaction__glyph')).toBeNull();
    expect(container.querySelector('.ui-chat-compaction__spinner')).not.toBeNull();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-compaction__spinner', 'ui-chat-compaction__text'],
    });
  });

  it('UIC-CHAT-47.2 is a status named by its words once it ends', () => {
    render(<ChatCompaction status="complete" />);
    const status = screen.getByRole('status');
    expect(status).not.toHaveAttribute('aria-busy');
    expect(status).toHaveTextContent('Conversation compacted');
  });

  it('UIC-CHAT-47.1 shows a status it does not know as complete', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stored data can hold a status this version does not know
    render(<ChatCompaction status={'paused' as ChatCompactionStatus} />);
    expect(screen.getByRole('status')).toHaveTextContent('Conversation compacted');
  });

  it('UIC-CHAT-47.3 draws a compaction part in its place among the parts', () => {
    render(
      <ChatParts
        messageId="reply"
        parts={[
          { type: 'text', text: 'Before' },
          {
            type: 'compaction',
            id: 'c1',
            status: 'complete',
            tokensBefore: 1200,
            tokensAfter: 300,
          },
          { type: 'text', text: 'After' },
        ]}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Conversation compacted · 1.2K to 300 tokens',
    );
  });
});
