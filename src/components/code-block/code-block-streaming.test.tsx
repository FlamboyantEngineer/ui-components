import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Markdown } from '../markdown/markdown.js';
import { createCodeBlockOverride } from './markdown-code-block.js';

const renderNode = createCodeBlockOverride();
const lines = Array.from({ length: 300 }, (_, index) => `const row${index} = "pear"; // ${index}`);
const fenced = (count: number) => `\`\`\`ts\n${lines.slice(0, count).join('\n')}\n`;

describe('CodeBlock while streaming', () => {
  it('UIC-CODE-BLOCK-1.4 draws only the lines a streamed chunk adds', async () => {
    const view = render(<Markdown source={fenced(299)} isStreaming renderNode={renderNode} />);
    const counts = await countCommits(() => {
      view.rerender(<Markdown source={fenced(300)} isStreaming renderNode={renderNode} />);
    });
    // The new line mounts; the 299 lines before it, unchanged, are not drawn again.
    expect(counts.mounted.CodeLine).toBe(1);
    expect(counts.drawn.CodeLine ?? 0).toBeLessThanOrEqual(1);
    const code = view.container.querySelector('.ui-code-block__code');
    expect(code?.textContent).toBe(`${lines.join('\n')}\n`);
    expect(code?.querySelectorAll('[data-token="string"]')).toHaveLength(300);
  });
});
