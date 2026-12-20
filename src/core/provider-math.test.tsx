import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CommentText } from '../components/comment-thread/comment-text.js';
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
