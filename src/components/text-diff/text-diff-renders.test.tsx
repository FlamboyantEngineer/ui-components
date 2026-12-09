import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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
});
