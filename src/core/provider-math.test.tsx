import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChatParts } from '../components/chat/chat-parts.js';
import { CommentText } from '../components/comment-thread/comment-text.js';
import { MathField } from '../components/math-preview/math-field.js';
import { MathPreview } from '../components/math-preview/math-preview.js';
import type { MathRenderer } from './math-renderer.js';
import { UiProvider, useMathRenderer } from './provider.js';

const named =
  (name: string): MathRenderer =>
  (source) => ({ ok: true, mathml: `<math><mi>${name}:${source}</mi></math>` });

function RendererName() {
  return <span>{useMathRenderer() ? 'set' : 'unset'}</span>;
}

describe('UiProvider renderMath', () => {
  it('UIC-PROVIDER-9.1 typesets Markdown comments and the Math Preview with the provider renderer', async () => {
    render(
      <UiProvider renderMath={named('host')}>
        <CommentText format="markdown" text="Area $r$" />
        <MathPreview source="s" />
      </UiProvider>,
    );
    expect((await screen.findByText('host:r')).localName).toBe('mi');
    expect((await screen.findByText('host:s')).localName).toBe('mi');
  });

  it('UIC-PROVIDER-9.1 lets a component renderer win and nested providers inherit it', async () => {
    render(
      <UiProvider renderMath={named('outer')}>
        <UiProvider locale="fr-FR">
          <CommentText format="markdown" text="$a$" />
          <CommentText format="markdown" text="$b$" renderMath={named('own')} />
          <RendererName />
        </UiProvider>
      </UiProvider>,
    );
    expect((await screen.findByText('outer:a')).localName).toBe('mi');
    expect((await screen.findByText('own:b')).localName).toBe('mi');
    expect(screen.getByText('set')).toBeInTheDocument();
  });

  it.each([
    ['a comment', <CommentText key="text" format="markdown" text="Area $r$" />],
    ['a message', <ChatParts key="parts" parts={[{ type: 'text', text: 'Area $r$' }]} />],
    ['a preview', <MathPreview key="preview" source="r" />],
    ['a field', <MathField key="field" label="Area" defaultValue="r" />],
  ])(
    'UIC-PROVIDER-9.1 typesets the math of %s on screen again when the provider changes its renderer',
    async (_, content) => {
      const answers: (() => void)[] = [];
      const slow: MathRenderer = (source) =>
        new Promise((resolve) => {
          answers.push(() => resolve({ ok: true, mathml: `<math><mi>new:${source}</mi></math>` }));
        });
      const old = named('old');
      const { rerender } = render(<UiProvider renderMath={old}>{content}</UiProvider>);
      await screen.findByText('old:r');
      rerender(<UiProvider renderMath={slow}>{content}</UiProvider>);
      await waitFor(() => expect(answers).toHaveLength(1));
      // The math shown stays until the new renderer answers.
      expect(screen.getByText('old:r').localName).toBe('mi');
      answers[0]?.();
      await screen.findByText('new:r');
      expect(screen.queryByText('old:r')).not.toBeInTheDocument();
      rerender(<UiProvider renderMath={old}>{content}</UiProvider>);
      await screen.findByText('old:r');
    },
  );

  it('UIC-PROVIDER-9.1 typesets math the earlier renderer refused', async () => {
    const refuse: MathRenderer = () => ({ ok: false, message: 'No fonts.' });
    const content = <CommentText format="markdown" text="Area $r$" />;
    const { rerender, container } = render(<UiProvider renderMath={refuse}>{content}</UiProvider>);
    await waitFor(() =>
      expect(container.querySelector('.ui-comment-text__math')).toHaveAttribute(
        'title',
        'No fonts.',
      ),
    );
    rerender(<UiProvider renderMath={named('new')}>{content}</UiProvider>);
    expect((await screen.findByText('new:r')).localName).toBe('mi');
  });

  it('UIC-PROVIDER-9.1 leaves comment math as its source outside every provider renderer', () => {
    const { container } = render(
      <>
        <CommentText format="markdown" text="Area $r^2$" />
        <RendererName />
      </>,
    );
    expect(container.querySelector('.ui-comment-text__math-source')).toHaveTextContent('$r^2$');
    expect(container.querySelector('math')).toBeNull();
    expect(screen.getByText('unset')).toBeInTheDocument();
  });
});
