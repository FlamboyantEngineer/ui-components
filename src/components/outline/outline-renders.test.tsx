import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Outline } from './outline.js';
import type { OutlineHeading } from './outline-tree.js';

// 50 chapters of three sections each.
const headings: OutlineHeading[] = Array.from({ length: 50 }, (_, chapter) => [
  { id: `c${chapter}`, label: `Chapter ${chapter}`, level: 1 },
  ...Array.from({ length: 3 }, (__, section) => ({
    id: `c${chapter}s${section}`,
    label: `Section ${chapter}.${section}`,
    level: 2,
  })),
]).flat();

const outline = (currentKey: string, className = 'toc') => (
  <Outline headings={headings} currentKey={currentKey} className={className} />
);

describe('Outline renders', () => {
  it('UIC-OUTLINE-2.3 a new current heading redraws only the entries whose marks change', async () => {
    const { rerender } = render(outline('c3s1'));
    const moved = await countCommits(() => {
      rerender(outline('c3s2'));
    });
    expect(moved.drawn.OutlineItem).toBe(2);
    const otherChapter = await countCommits(() => {
      rerender(outline('c40s0'));
    });
    // The old and new section and the two chapters they sit in.
    expect(otherChapter.drawn.OutlineItem).toBe(4);
  });

  it('UIC-OUTLINE-2.3 a parent render with the same headings redraws no entry', async () => {
    const { rerender } = render(outline('c3s1'));
    const restyled = await countCommits(() => {
      rerender(outline('c3s1', 'contents'));
    });
    expect(restyled.drawn).not.toHaveProperty('OutlineItem');
  });

  it('UIC-OUTLINE-2.3 collapsing one entry redraws that entry only', async () => {
    const user = userEvent.setup();
    render(outline('c3s1'));
    const collapsed = await countCommits(async () => {
      await user.click(screen.getByRole('button', { name: 'Sections in Chapter 10' }));
    });
    expect(collapsed.drawn.OutlineItem).toBe(1);
  });
});
