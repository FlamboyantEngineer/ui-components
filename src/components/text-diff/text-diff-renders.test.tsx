import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { countCommits } from '../../../test/render-counts.js';
import { TextDiff } from './text-diff.js';

// 400 lines, every 40th changed, with enough context that nothing folds.
const oldLines = Array.from({ length: 400 }, (_, index) => `line ${index}`);
const newLines = oldLines.map((line, index) => (index % 40 === 20 ? `${line} edited` : line));

describe('TextDiff rendering', () => {
  for (const layout of ['unified', 'split'] as const) {
    it(`UIC-TEXT-DIFF-2.3 draws only the rows of the changes it moves between (${layout})`, async () => {
      const user = userEvent.setup();
      const renderLineWidget = vi.fn(() => null);
      render(
        <TextDiff
          oldText={oldLines.join('\n')}
          newText={newLines.join('\n')}
          layout={layout}
          context={400}
          renderLineWidget={renderLineWidget}
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Next change' }));
      renderLineWidget.mockClear();
      const counts = await countCommits(() => user.keyboard('n'));
      // The change it leaves and the one it reaches: two lines each, on one side or both.
      expect(counts.drawn.LineRows ?? 0).toBeLessThanOrEqual(4);
      expect(renderLineWidget.mock.calls.length).toBeLessThanOrEqual(4);
    });
  }

  for (const layout of ['unified', 'split'] as const) {
    it(`UIC-TEXT-DIFF-1.8 mounts the chunks near the view and the current change's (${layout})`, async () => {
      // An observer that reports nothing: only the first chunk is near, as before the view is known.
      vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
      try {
        const user = userEvent.setup();
        let container: HTMLElement | undefined;
        const counts = await countCommits(() => {
          ({ container } = render(
            <TextDiff
              oldText={oldLines.join('\n')}
              newText={newLines.join('\n')}
              layout={layout}
              context={400}
            />,
          ));
        });
        const panes = layout === 'split' ? 2 : 1;
        expect(counts.mounted.LineRows).toBeLessThanOrEqual(50 * panes);
        expect(container?.querySelectorAll('.ui-text-diff__window').length).toBeGreaterThan(0);
        // The last change sits in a chunk not drawn yet: moving to it draws it and focuses its row.
        await user.click(screen.getByRole('button', { name: 'Next change' }));
        for (let step = 0; step < 9; step += 1) await user.keyboard('n');
        expect(document.activeElement).toHaveTextContent(/line 380/);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  }
});
