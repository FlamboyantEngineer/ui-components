import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { describeMathText, renderMath } from '../../../test/math-text-cases.js';
import { UiProvider } from '../../core/provider.js';
import type { ChatPart } from './chat-part.js';
import { ChatParts } from './chat-parts.js';

function text(value: string, more: Partial<Extract<ChatPart, { type: 'text' }>> = {}): ChatPart[] {
  return [{ type: 'text', text: value, ...more }];
}

describeMathText({
  id: 'UIC-CHAT-26.6',
  rootClass: 'ui-chat-parts',
  renderText: (value, renderMath) => <ChatParts renderMath={renderMath} parts={text(value)} />,
});

describe('ChatParts math', () => {
  it('UIC-CHAT-26.6 keeps math source out of emphasis and beside the host tokens', async () => {
    const value = 'Ask @Ana: $a*b*c$';
    render(
      <ChatParts
        renderMath={renderMath}
        parts={text(value, {
          tokens: [{ start: 4, end: 8, kind: 'mention', id: 'ana', label: '@Ana' }],
        })}
      />,
    );
    expect((await screen.findByText('a*b*c')).localName).toBe('mi');
    expect(screen.getByText('@Ana').closest('.ui-chat-parts__token')).toHaveAttribute(
      'data-kind',
      'mention',
    );
  });

  it('UIC-CHAT-26.6 reads math by default, and none with math false or in plain text', () => {
    const { container, rerender } = render(<ChatParts math={false} parts={text('$x$')} />);
    expect(container).toHaveTextContent('$x$');
    expect(container.querySelector('.ui-chat-parts__math')).toBeNull();
    rerender(<ChatParts textFormat="plain" parts={text('$x$')} />);
    expect(container.querySelector('.ui-chat-parts__math')).toBeNull();
    rerender(<ChatParts parts={text('$x$')} />);
    const slot = container.querySelector('.ui-chat-parts__math');
    expect(slot).toHaveAttribute('data-display', 'inline');
    expect(slot?.querySelector('.ui-chat-parts__math-source')).toHaveTextContent('$x$');
  });

  it('UIC-CHAT-26.6 typesets with the provider renderer, and keeps typeset math while the text streams', async () => {
    const { rerender } = render(
      <UiProvider renderMath={renderMath}>
        <ChatParts parts={text('Then $e1$ and', { status: 'streaming' })} isStreaming />
      </UiProvider>,
    );
    const first = await screen.findByText('e1');
    rerender(
      <UiProvider renderMath={renderMath}>
        <ChatParts parts={text('Then $e1$ and $e2$', { status: 'streaming' })} isStreaming />
      </UiProvider>,
    );
    expect((await screen.findByText('e2')).localName).toBe('mi');
    expect(screen.getByText('e1')).toBe(first);
  });

  it('UIC-CHAT-26.6 keeps the blocks around stray dollars', () => {
    render(
      <ChatParts
        renderMath={renderMath}
        parts={text('- item $a\n- item b$ done\n\n| Now | Then |\n|---|---|\n| $5 | 6$ |')}
      />,
    );
    expect(screen.getAllByRole('listitem').map((item) => item.textContent.trim())).toEqual([
      'item $a',
      'item b$ done',
    ]);
    expect(screen.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['$5', '6$']);
  });
});
