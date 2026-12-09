import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { countCommits } from '../../../test/render-counts.js';
import { createCodeTokenizer } from '../code-editor/code-languages.js';
import { Markdown } from '../markdown/markdown.js';
import { CodeBlock } from './code-block.js';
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
    // The new line mounts; the 299 lines before it, unchanged, are not drawn again. Past 100 lines
    // the block draws in chunks of 50, so the empty line after the final break, which moves into
    // a new chunk here, mounts again too.
    expect(counts.mounted.CodeLine).toBeLessThanOrEqual(2);
    expect(counts.drawn.CodeLine ?? 0).toBeLessThanOrEqual(1);
    const code = view.container.querySelector('.ui-code-block__code');
    expect(code?.textContent).toBe(`${lines.join('\n')}\n`);
    expect(code?.querySelectorAll('[data-token="string"]')).toHaveLength(300);
  });

  it('UIC-CODE-BLOCK-1.4 colors a custom token whose closer streams in lines later', () => {
    const tokenize = createCodeTokenizer([{ type: 'string', pattern: /"[^"]*"/ }]);
    const chunks = ['x = "one', '\ntwo', '\nthree', '\nfour', '\nfive" + y'];
    let code = '';
    const view = render(<CodeBlock code={code} tokenize={tokenize} />);
    for (const chunk of chunks) {
      code += chunk;
      view.rerender(<CodeBlock code={code} tokenize={tokenize} />);
    }
    const strings = [...view.container.querySelectorAll('[data-token="string"]')];
    expect(strings.map((token) => token.textContent).join('\n')).toBe(
      '"one\ntwo\nthree\nfour\nfive"',
    );
  });
});

describe('CodeBlock at size', () => {
  it('UIC-CODE-BLOCK-1.8 mounts the lines of the chunks near the view, the rest as their text', async () => {
    // An observer that reports nothing: only the first chunk is near, as before the view is known.
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    try {
      const code = Array.from({ length: 5000 }, (_, index) => `const row${index} = "pear";`).join(
        '\n',
      );
      const tokenize = createCodeTokenizer([{ type: 'string', pattern: /"[^"]*"/ }]);
      let container: HTMLElement | undefined;
      const counts = await countCommits(() => {
        ({ container } = render(<CodeBlock code={code} tokenize={tokenize} />));
      });
      expect(counts.mounted.CodeLine).toBe(50);
      expect(container?.querySelectorAll('.ui-code-block__window')).toHaveLength(99);
      // The text stays whole, for find in page, a selection and Copy.
      expect(container?.querySelector('.ui-code-block__code')?.textContent).toBe(code);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
