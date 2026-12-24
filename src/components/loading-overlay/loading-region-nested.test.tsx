import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { LoadingRegion } from './loading-overlay.js';

// Focus returns through nested regions whatever order their loads end in (UIC-LOADING-OVERLAY-3.4).

/** Regions nested outermost first, `loading[i]` driving the i-th, around an editor. */
function Nested({ loading }: { loading: readonly boolean[] }) {
  const content = loading.reduceRight<ReactNode>(
    (inner, isLoading, index) => (
      <LoadingRegion label={`Level ${index}`} isLoading={isLoading} data-level={index}>
        {inner}
      </LoadingRegion>
    ),
    <input aria-label="Editor" />,
  );
  return (
    <>
      {content}
      <button type="button">Elsewhere</button>
    </>
  );
}

const level = (index: number) =>
  document.querySelector<HTMLElement>(`.ui-loading-region[data-level="${index}"]`);

/** Renders the regions idle and focuses the editor. `load('01')` makes only the inner of two load. */
function setup(depth: number) {
  const { rerender } = render(<Nested loading={Array<boolean>(depth).fill(false)} />);
  const editor = screen.getByRole('textbox', { name: 'Editor' });
  act(() => editor.focus());
  const load = (flags: string) =>
    rerender(<Nested loading={Array.from(flags, (flag) => flag === '1')} />);
  return { editor, load };
}

interface NestedCase {
  title: string;
  /** Which regions load, outermost first, and the level that then holds focus where it is checked. */
  steps: Array<[flags: string, focused?: number]>;
}

describe('LoadingRegion nesting', () => {
  it.each<NestedCase>([
    {
      title: 'UIC-LOADING-OVERLAY-3.4 returns focus when the inner load ends before the outer one',
      steps: [['01', 1], ['11', 0], ['10', 0], ['00']],
    },
    {
      title: 'UIC-LOADING-OVERLAY-3.4 returns focus when the outer load ends before the inner one',
      steps: [['01'], ['11'], ['01', 1], ['00']],
    },
    {
      title:
        'UIC-LOADING-OVERLAY-3.4 holds focus in the inner region when the outer load started first and ends first',
      steps: [['10', 0], ['11'], ['01', 1], ['00']],
    },
    {
      title: 'UIC-LOADING-OVERLAY-3.4 returns focus after simultaneous starts and ends',
      steps: [['11', 0], ['00']],
    },
    {
      title:
        'UIC-LOADING-OVERLAY-3.4 holds focus on the outermost remaining blocker through three levels',
      steps: [['100'], ['111', 0], ['011', 1], ['001', 2], ['000']],
    },
    {
      title: 'UIC-LOADING-OVERLAY-3.4 returns focus through three levels ending inside out',
      steps: [['001'], ['011'], ['111', 0], ['110'], ['100', 0], ['000']],
    },
    {
      // The inner region loads again while the outer one still blocks.
      title: 'UIC-LOADING-OVERLAY-3.4 survives a load that interrupts the chain',
      steps: [['01'], ['11'], ['10'], ['11'], ['10'], ['00']],
    },
  ])('$title', ({ steps }) => {
    const { editor, load } = setup(steps[0]?.[0].length ?? 0);
    for (const [flags, focused] of steps) {
      load(flags);
      if (focused !== undefined) expect(level(focused)).toHaveFocus();
    }
    expect(editor).toHaveFocus();
  });

  it('UIC-LOADING-OVERLAY-3.4 leaves focus the reader moved elsewhere during a nested load', () => {
    const { load } = setup(2);
    load('01');
    load('11');
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    act(() => elsewhere.focus());
    load('10');
    load('00');
    expect(elsewhere).toHaveFocus();
  });
});
