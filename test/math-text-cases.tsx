import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { MathRenderer } from '../src/core/math-renderer.js';

/** Typesets every source as one identifier, so a test can find it by its text. */
export const renderMath: MathRenderer = (source, { displayMode }) =>
  source.includes('bad')
    ? { ok: false, message: 'Undefined control sequence' }
    : {
        ok: true,
        mathml: `<math display="${displayMode ? 'block' : 'inline'}"><mi>${source}</mi></math>`,
      };

type RenderText = (value: string, renderMath: MathRenderer) => ReactElement;

/**
 * The math every component that draws Markdown text typesets alike: one suite, called by the tests
 * of each such component with its own requirement id, written out so `check:specs` finds it.
 */
export function describeMathText({
  id,
  rootClass,
  renderText,
  renderInlineText = renderText,
}: {
  id: string;
  /** The component's hook class, which prefixes its math slots. */
  rootClass: string;
  renderText: RenderText;
  /** Text of one line, where the component has a format of its own for it. */
  renderInlineText?: RenderText;
}) {
  const mathSlot = `.${rootClass}__math`;
  const writtenSource = `.${rootClass}__math-source`;

  describe(`${rootClass} math`, () => {
    it(`${id} typesets inline and display math in block Markdown`, async () => {
      const { container } = render(
        renderText('Area **is** $r2$ and\n\n$$sum$$\n\nnot `$code$` or $5 and $10.', renderMath),
      );
      const inline = await screen.findByText('r2');
      expect(inline.closest('math')?.getAttribute('display')).toBe('inline');
      expect(screen.getByText('sum').closest('math')?.getAttribute('display')).toBe('block');
      const slots = container.querySelectorAll(mathSlot);
      expect([...slots].map((slot) => slot.getAttribute('data-display'))).toEqual([
        'inline',
        'display',
      ]);
      expect(container.querySelector('code')).toHaveTextContent('$code$');
      expect(container).toHaveTextContent('or $5 and $10.');
      expect(container.querySelector('strong')).toHaveTextContent('is');
    });

    it(`${id} shows math that does not typeset as written`, async () => {
      const { container } = render(renderInlineText(String.raw`See $\bad{x}$.`, renderMath));
      const slot = container.querySelector(mathSlot);
      await expect.poll(() => slot?.getAttribute('data-status')).toBe('invalid');
      expect(slot).toHaveTextContent(String.raw`$\bad{x}$`);
      expect(slot).toHaveAttribute('title', 'Undefined control sequence');
      expect(container.querySelector('math')).toBeNull();
    });

    it(`${id} keeps typeset math when renderMath is a new function each render`, async () => {
      let calls = 0;
      const counted = (): MathRenderer => (source, options) => {
        calls += 1;
        return renderMath(source, options);
      };
      const { container, rerender } = render(renderText('Then $kept$', counted()));
      const first = await screen.findByText('kept');
      rerender(renderText('Then $kept$', counted()));
      expect(screen.getByText('kept')).toBe(first);
      expect(container.querySelector(writtenSource)).toBeNull();
      expect(calls).toBe(1);
    });

    it(`${id} draws math it typeset before at once when it mounts again`, async () => {
      const { unmount } = render(renderText('Then $kept$', renderMath));
      await screen.findByText('kept');
      unmount();
      const { container } = render(renderText('Then $kept$', renderMath));
      expect(screen.getByText('kept').localName).toBe('mi');
      expect(container.querySelector(writtenSource)).toBeNull();
    });

    it(`${id} leaves math longer than 10,000 characters as written`, async () => {
      const asked: number[] = [];
      const counted: MathRenderer = (source, options) => {
        asked.push(source.length);
        return renderMath(source, options);
      };
      const long = 'x'.repeat(10_001);
      const { container } = render(renderText(`$${long}$ and $y$`, counted));
      await screen.findByText('y');
      const slot = container.querySelector(mathSlot);
      expect(slot).toHaveAttribute('data-status', 'invalid');
      expect(slot).toHaveAttribute('title', expect.stringMatching(/^Longer than 10,?000 /));
      expect(slot).toHaveTextContent(`$${long}$`);
      expect(asked).toEqual([1]);
    });
  });
}
