import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CodeEditor } from './code-editor.js';

const source = ['let a = (1)', 'let b = 2', 'let c = 3', 'let d = 4'].join('\n');

function Editor() {
  const [value, setValue] = useState(source);
  return (
    <CodeEditor
      variant="surface"
      aria-label="Source"
      language="javascript"
      value={value}
      onChange={setValue}
    />
  );
}

/** Matches exactly `text`, so a check of the copy's text is not a check of a part of it. */
function exactly(text: string) {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
}

function highlight(container: HTMLElement) {
  return container.querySelector('.ui-code-editor__highlight') as HTMLElement;
}

/** What changed in the highlighted copy while `act` ran: the lines changed in place and those added. */
async function changedLines(container: HTMLElement, act: () => Promise<void>) {
  const copy = highlight(container);
  const records: MutationRecord[] = [];
  const observer = new MutationObserver((delivered) => records.push(...delivered));
  observer.observe(copy, { subtree: true, childList: true, characterData: true, attributes: true });
  await act();
  records.push(...observer.takeRecords());
  observer.disconnect();
  const changed = new Set<string>();
  for (const { target, addedNodes } of records) {
    if (target === copy) {
      addedNodes.forEach((line) => changed.add(`added ${line.textContent}`));
      continue;
    }
    let line: Node | null = target;
    while (line?.parentNode !== copy) line = line?.parentNode ?? null;
    changed.add(`changed ${line.textContent}`);
  }
  return [...changed];
}

describe('highlighted copy', () => {
  it('UIC-CODE-EDITOR-1.2 draws each line in its own block ending in its line break', () => {
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value={'a\n\nb\n'} />,
    );
    const copy = highlight(container);
    expect([...copy.children].map((line) => [line.tagName, line.textContent])).toEqual([
      ['DIV', 'a\n'],
      ['DIV', '\n'],
      ['DIV', 'b\n'],
      ['DIV', '\n'],
    ]);
    expect(copy).toHaveTextContent(exactly('a\n\nb\n\n'), { normalizeWhitespace: false });
  });

  it('UIC-CODE-EDITOR-1.2 draws again only the line a key edits', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor />);
    const input = screen.getByRole('textbox', { name: 'Source' }) as HTMLTextAreaElement;
    await user.click(input);
    input.setSelectionRange(source.indexOf('2') + 1, source.indexOf('2') + 1);
    expect(await changedLines(container, () => user.keyboard('5'))).toEqual([
      'changed let b = 25\n',
    ]);
    expect(await changedLines(container, () => user.keyboard('{Enter}'))).toEqual(['added \n']);
    expect(highlight(container)).toHaveTextContent(exactly(`${input.value}\n`), {
      normalizeWhitespace: false,
    });
  });

  it('UIC-CODE-EDITOR-1.2 UIC-CODE-EDITOR-6.5 draws nothing again for a caret move, and only the lines of a moved bracket mark', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor />);
    const input = screen.getByRole('textbox', { name: 'Source' }) as HTMLTextAreaElement;
    await user.click(input);
    input.setSelectionRange(source.length, source.length);
    await user.keyboard('{ArrowLeft}');
    expect(await changedLines(container, () => user.keyboard('{ArrowLeft}{ArrowUp}'))).toEqual([]);
    input.setSelectionRange(9, 9);
    expect(await changedLines(container, () => user.keyboard('{ArrowRight}'))).toEqual([
      'changed let a = (1)\n',
    ]);
    expect(container.querySelectorAll('.ui-code-editor__bracket')).toHaveLength(2);
  });
});
