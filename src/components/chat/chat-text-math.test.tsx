import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MathRenderer } from '../../core/math-renderer.js';
import { UiProvider } from '../../core/provider.js';
import type { ChatPart } from './chat-part.js';
import { ChatParts } from './chat-parts.js';

/** Typesets every source as one identifier, so a test can find it by its text. */
const renderMath: MathRenderer = (source, { displayMode }) =>
  source.includes('bad')
    ? { ok: false, message: 'Undefined control sequence' }
    : {
        ok: true,
        mathml: `<math display="${displayMode ? 'block' : 'inline'}"><mi>${source}</mi></math>`,
      };

function text(value: string, more: Partial<Extract<ChatPart, { type: 'text' }>> = {}): ChatPart[] {
  return [{ type: 'text', text: value, ...more }];
}

describe('ChatParts math', () => {
  it('UIC-CHAT-26.6 typesets inline and display math in Markdown text', async () => {
    const { container } = render(
      <ChatParts
        renderMath={renderMath}
        parts={text('Area **is** $r2$ and\n\n$$sum$$\n\nnot `$code$` or $5 and $10.')}
      />,
    );
    expect((await screen.findByText('r2')).closest('math')?.getAttribute('display')).toBe('inline');
    expect(screen.getByText('sum').closest('math')?.getAttribute('display')).toBe('block');
    const slots = container.querySelectorAll('.ui-chat-parts__math');
    expect([...slots].map((slot) => slot.getAttribute('data-display'))).toEqual([
      'inline',
      'display',
    ]);
    expect(container.querySelector('code')).toHaveTextContent('$code$');
    expect(container).toHaveTextContent('or $5 and $10.');
    expect(container.querySelector('strong')).toHaveTextContent('is');
  });

  it('UIC-CHAT-26.6 shows math that does not typeset as written', async () => {
    const { container } = render(
      <ChatParts renderMath={renderMath} parts={text(String.raw`See $\bad{x}$.`)} />,
    );
    const slot = container.querySelector('.ui-chat-parts__math');
    await expect.poll(() => slot?.getAttribute('data-status')).toBe('invalid');
    expect(slot).toHaveTextContent(String.raw`$\bad{x}$`);
    expect(slot).toHaveAttribute('title', 'Undefined control sequence');
    expect(container.querySelector('math')).toBeNull();
  });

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
});
