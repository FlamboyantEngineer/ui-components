import { act, fireEvent, render, type RenderResult, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, StrictMode, useState } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  createDeferredCompletions,
  expectReplacedSourceDropsCompletions,
  expectReplacedValueDropsCompletions,
} from '../../../test/completion-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordResizes, stubReportedSize } from '../../../test/observers.js';
import {
  type Completion,
  type Completions,
  matchCompletions,
} from '../completion-list/completion-list.js';
import { CodeEditor, type CodeEditorSurfaceProps, type CodeToken } from './code-editor.js';
import { findCompletionQuery } from './completion-match.js';

const words = /(\s+|[a-z]+|\d+|.)/g;

/** The lines of a chunk of the highlighted copy, by its line breaks. */
function linesIn(chunk: Element): number {
  return (chunk.textContent?.match(/\n/g) ?? []).length;
}

/** A small sample language: words are keywords, digits are numbers, the rest is plain. */
function tokenize(source: string): CodeToken[] {
  return (source.match(words) ?? []).map((text) => ({
    text,
    type: /^[a-z]+$/.test(text) ? 'keyword' : /^\d+$/.test(text) ? 'number' : null,
  }));
}

const vocabulary: Completion[] = [
  { label: 'fruit.apple', description: 'A crisp fruit' },
  { label: 'fruit.apricot' },
  { label: 'fruit.banana' },
  { label: 'city' },
];

function Editor({
  initialValue = '',
  ...props
}: Omit<CodeEditorSurfaceProps, 'value' | 'variant'> & { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <CodeEditor
      variant="surface"
      aria-label="Source"
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        props.onChange?.(next);
      }}
    />
  );
}

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-code-editor');
}

function highlight(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-code-editor__highlight');
}

const active = () => screen.getByRole('option', { selected: true }).textContent;

describe('CodeEditor', () => {
  it('UIC-CODE-EDITOR-1.1 keeps a rejected edit’s caret out of a replacement source', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const editor = (value: string) => (
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value={value}
        onChange={onChange}
        indentWithTab
        indent={4}
      />
    );
    const { rerender } = render(editor('abc'));
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Source' });
    await user.click(input);
    await user.keyboard('{End}{Tab}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('abc ');
    const replacement = 'A different document';
    rerender(editor(replacement));
    expect(input).toHaveValue(replacement);
    expect(input.selectionStart).toBe(replacement.length);
  });

  it('UIC-CODE-EDITOR-1.1 edits the source in a text area over a hidden highlighted copy', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Editor initialValue="let" onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Source' });
    expect(input.tagName).toBe('TEXTAREA');
    expect(input).toHaveClass('ui-code-editor__input');
    expect(input).toHaveAttribute('spellcheck', 'false');
    await user.type(input, ' x');
    expect(input).toHaveValue('let x');
    expect(onChange).toHaveBeenLastCalledWith('let x');
    expect(highlight(container)).toHaveAttribute('aria-hidden', 'true');
    expect(highlight(container)?.textContent).toBe('let x\n');
    expectHooksMatchSpec(container, 'CODE-EDITOR', {
      slots: ['surface', 'code', 'highlight', 'input'],
    });
  });

  it('UIC-CODE-EDITOR-1.2 draws each typed token in a token slot and plain runs as text', () => {
    const { container, rerender } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value={'let a = 12\n'}
        tokenize={tokenize}
      />,
    );
    const tokens = [...container.querySelectorAll('.ui-code-editor__token')];
    expect(tokens.map((token) => [token.textContent, token.getAttribute('data-token')])).toEqual([
      ['let', 'keyword'],
      ['a', 'keyword'],
      ['12', 'number'],
    ]);
    expect(highlight(container)?.textContent).toBe('let a = 12\n\n');
    expectHooksMatchSpec(container, 'CODE-EDITOR', { slots: ['token'] });
    rerender(<CodeEditor variant="surface" aria-label="Source" value="let a" />);
    expect(container.querySelector('.ui-code-editor__token')).toBeNull();
    expect(highlight(container)?.textContent).toBe('let a\n');
  });

  it('UIC-CODE-EDITOR-1.3 keeps the highlighted copy and the gutter at the input scroll offset', () => {
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value={'a\nb\nc'} lineNumbers />,
    );
    const input = screen.getByRole('textbox');
    input.scrollTop = 40;
    input.scrollLeft = 12;
    fireEvent.scroll(input);
    expect(highlight(container)?.scrollTop).toBe(40);
    expect(highlight(container)?.scrollLeft).toBe(12);
    expect(container.querySelector('.ui-code-editor__gutter')?.scrollTop).toBe(40);
  });

  it('UIC-CODE-EDITOR-1.4 publishes the size and wraps long lines unless wrapping is off', () => {
    const { container, rerender } = render(
      <CodeEditor variant="surface" aria-label="Source" value="" />,
    );
    expect(root(container)).toHaveAttribute('data-size', 'md');
    expect(root(container)).toHaveAttribute('data-wrap', 'soft');
    expect(screen.getByRole('textbox')).toHaveAttribute('wrap', 'soft');
    for (const size of ['sm', 'md', 'lg'] as const) {
      rerender(
        <CodeEditor variant="surface" aria-label="Source" value="" size={size} wrap="off" />,
      );
      expect(root(container)).toHaveAttribute('data-size', size);
      expect(root(container)).toHaveAttribute('data-wrap', 'off');
      expect(screen.getByRole('textbox')).toHaveAttribute('wrap', 'off');
      expectHooksMatchSpec(container, 'CODE-EDITOR');
    }
  });

  it("UIC-CODE-EDITOR-1.4 gives a multiline surface the caller's height, at least 72 pixels", () => {
    const { container, rerender } = render(
      <CodeEditor variant="surface" aria-label="Source" value="" height={420} />,
    );
    const surface = () => container.querySelector<HTMLElement>('.ui-code-editor__surface');
    expect(surface()).toHaveStyle({ height: '420px' });
    rerender(<CodeEditor variant="surface" aria-label="Source" value="" height={20} />);
    expect(surface()).toHaveStyle({ height: '72px' });
    rerender(<CodeEditor label="Query" value="" height={300} />);
    expect(surface()).toHaveStyle({ height: '300px' });
    rerender(
      <CodeEditor variant="surface" aria-label="Source" value="" height={300} multiline={false} />,
    );
    expect(surface()?.style.height).toBe('');
  });

  it('UIC-CODE-EDITOR-1.8 publishes the resize direction, none for a single line', () => {
    const { container, rerender } = render(
      <CodeEditor variant="surface" aria-label="Source" value="" />,
    );
    expect(root(container)).toHaveAttribute('data-resize', 'vertical');
    for (const resize of ['vertical', 'both', 'none'] as const) {
      rerender(<CodeEditor variant="surface" aria-label="Source" value="" resize={resize} />);
      expect(root(container)).toHaveAttribute('data-resize', resize);
      expectHooksMatchSpec(container, 'CODE-EDITOR');
    }
    rerender(
      <CodeEditor variant="surface" aria-label="Source" value="" resize="both" multiline={false} />,
    );
    expect(root(container)).toHaveAttribute('data-resize', 'none');
    rerender(<CodeEditor label="Source" value="" resize="both" />);
    expect(container.querySelector('.ui-code-editor[data-variant="surface"]')).toHaveAttribute(
      'data-resize',
      'both',
    );
  });

  it('UIC-CODE-EDITOR-1.5 shows the toolbar row above the source', () => {
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value=""
        toolbar={<button type="button">Run</button>}
      />,
    );
    const toolbar = container.querySelector('.ui-code-editor__toolbar');
    expect(toolbar).toContainElement(screen.getByRole('button', { name: 'Run' }));
    expect(toolbar?.nextElementSibling).toHaveClass('ui-code-editor__surface');
    expectHooksMatchSpec(container, 'CODE-EDITOR', { slots: ['toolbar'] });
  });

  it('UIC-CODE-EDITOR-1.1 hands its text area props and handlers to the text area', async () => {
    const user = userEvent.setup();
    const events: string[] = [];
    render(
      <>
        <p id="source-error">Fix the source.</p>
        <Editor
          placeholder="Write a query"
          aria-errormessage="source-error"
          isRequired
          onFocus={() => events.push('focus')}
          onBlur={() => events.push('blur')}
          onKeyDown={(event) => events.push(`down:${event.key}`)}
          onKeyUp={(event) => events.push(`up:${event.key}`)}
        />
      </>,
    );
    const input = screen.getByRole('textbox', { name: 'Source' });
    expect(input).toHaveAttribute('placeholder', 'Write a query');
    expect(input).toHaveAttribute('aria-errormessage', 'source-error');
    expect(input).toBeRequired();
    expect(input.closest('.ui-code-editor')).toHaveAttribute('data-required', 'true');
    expect(input).toHaveAttribute('spellcheck', 'false');
    await user.click(input);
    await user.keyboard('x');
    await user.tab();
    expect(events).toEqual(['focus', 'down:x', 'up:x', 'down:Tab', 'blur']);
  });

  it('UIC-CODE-EDITOR-1.1 submits the source with its form under its name', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="Query">
        <Editor name="source" initialValue="select 1" />
      </form>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Source' }), ' + 2');
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Query' });
    expect(new FormData(form).get('source')).toBe('select 1 + 2');
  });

  it('UIC-CODE-EDITOR-1.6 locks a read-only or disabled editor and offers no completions', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <Editor initialValue="fruit." completions={vocabulary} isReadOnly />,
    );
    expect(root(container)).toHaveAttribute('data-readonly', 'true');
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('readonly');
    await user.click(input);
    await user.keyboard('{End}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    rerender(<Editor initialValue="fruit." completions={vocabulary} isDisabled />);
    expect(root(container)).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('textbox')).toBeDisabled();
    expectHooksMatchSpec(container, 'CODE-EDITOR');
  });

  it('UIC-CODE-EDITOR-2.1 numbers each source line in a hidden gutter', () => {
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value={'one\n\nthree'} lineNumbers />,
    );
    expect(root(container)).toHaveAttribute('data-numbered', 'true');
    const gutter = container.querySelector('.ui-code-editor__gutter');
    expect(gutter).toHaveAttribute('aria-hidden', 'true');
    const lines = [...container.querySelectorAll('.ui-code-editor__line')];
    expect(
      lines.map((line) => line.querySelector('.ui-code-editor__line-number')?.textContent),
    ).toEqual(['1', '2', '3']);
    expect(
      lines.map((line) => line.querySelector('.ui-code-editor__line-text')?.textContent),
    ).toEqual(['one', '​', 'three']);
    expectHooksMatchSpec(container, 'CODE-EDITOR', {
      slots: ['gutter', 'line', 'line-number', 'line-text'],
    });
  });

  it('UIC-CODE-EDITOR-2.3 numbers an excerpt from its first line, and diagnostics follow it', () => {
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value={'one\ntwo\nthree'}
        lineNumbers
        firstLineNumber={120}
        diagnostics={[
          { message: 'Odd.', line: 121, column: 1, severity: 'warning' },
          { message: 'Bad.', line: 122, column: 1, endLine: 122, endColumn: 3 },
          { message: 'Elsewhere.', line: 4 },
        ]}
      />,
    );
    const lines = [...container.querySelectorAll('.ui-code-editor__line')];
    expect(
      lines.map((line) => line.querySelector('.ui-code-editor__line-number')?.textContent),
    ).toEqual(['120', '121', '122']);
    expect(lines.map((line) => line.getAttribute('data-severity'))).toEqual([
      null,
      'warning',
      'error',
    ]);
    const marks = [...container.querySelectorAll('.ui-code-editor__mark')];
    expect(marks.map((mark) => mark.textContent)).toEqual(['two', 'th']);
    const listed = [...container.querySelectorAll('.ui-code-editor__diagnostics li')];
    expect(listed.map((item) => item.textContent)).toEqual([
      '121:1 Odd.',
      '122:1 Bad.',
      '4 Elsewhere.',
    ]);
    expectHooksMatchSpec(container, 'CODE-EDITOR', { slots: ['line-number', 'mark'] });
  });

  it("UIC-CODE-EDITOR-2.2 gives the gutter the input's text width so wrapped lines keep one number", () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    stubReportedSize({ width: 320, height: 80 });
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value="a" lineNumbers />,
    );
    const gutter = container.querySelector<HTMLElement>('.ui-code-editor__gutter');
    expect(gutter?.style.getPropertyValue('--ui-code-editor-text-width')).toBe('320px');
    expectHooksMatchSpec(container, 'CODE-EDITOR');
  });

  it('UIC-CODE-EDITOR-12.3 watches each chunk of lines once and keeps its watch while typing within a line', async () => {
    const user = userEvent.setup();
    const { observed } = recordResizes();
    const diagnostics = [{ message: 'Unknown name.', line: 3 }];
    function Editor() {
      const [value, setValue] = useState(Array.from({ length: 200 }, (_, i) => `l${i}`).join('\n'));
      return (
        <CodeEditor
          variant="surface"
          aria-label="Source"
          value={value}
          onChange={setValue}
          lineNumbers
          diagnostics={diagnostics}
        />
      );
    }
    const { container } = render(<Editor />);
    const chunks = [...(container.querySelector('.ui-code-editor__highlight')?.children ?? [])];
    expect(chunks).toHaveLength(4);
    expect(observed).toContain(screen.getByRole('textbox', { name: 'Source' }));
    expect(
      observed.filter((element) => element.parentElement?.matches('.ui-code-editor__highlight')),
    ).toEqual(chunks);
    const before = observed.length;
    await user.type(screen.getByRole('textbox', { name: 'Source' }), 'x');
    expect(observed.slice(before)).toEqual([]);
  });

  it('UIC-CODE-EDITOR-1.10 draws line by line only the chunks within a viewport of the visible part, and moves them on scroll', () => {
    // A laid out editor: a 100 px viewport, 10 px lines, each chunk as tall as its lines.
    const lineHeight = 10;
    let scroll = 0;
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    const scrolled = vi
      .spyOn(Element.prototype, 'scrollTop', 'get')
      .mockImplementation(() => scroll);
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const parent = this.parentElement;
      if (!parent?.matches('.ui-code-editor__highlight')) return new DOMRect(0, 0, 0, 0);
      const before = [...parent.children].slice(0, [...parent.children].indexOf(this));
      const top = before.reduce((sum, chunk) => sum + linesIn(chunk) * lineHeight, 0);
      return new DOMRect(0, top - scroll, 100, linesIn(this) * lineHeight);
    });
    const value = Array.from({ length: 640 }, (_, index) => `line ${index}`).join('\n');
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value={value} lineNumbers />,
    );
    const input = screen.getByRole('textbox', { name: 'Source' });
    const drawn = () =>
      [...(container.querySelector('.ui-code-editor__highlight')?.children ?? [])].map(
        (chunk) => chunk.children.length > 0,
      );
    expect(drawn()).toEqual([true, false, false, false, false, false, false, false, false, false]);
    expect(container.querySelectorAll('.ui-code-editor__line')).toHaveLength(64);
    scroll = 3200;
    fireEvent.scroll(input);
    expect(drawn()).toEqual([false, false, false, false, true, true, false, false, false, false]);
    expect(
      screen.getByText('line 300', { selector: '.ui-code-editor__line-text' }),
    ).toBeInTheDocument();
    // Every chunk keeps its text, drawn or not, so the copy's text stays the source.
    expect(container.querySelector('.ui-code-editor__highlight')?.textContent).toBe(`${value}\n`);
    height.mockRestore();
    scrolled.mockRestore();
    rect.mockRestore();
  });

  it('UIC-CODE-EDITOR-3.1 lists diagnostics with their place and describes the input with them', () => {
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        aria-describedby="hint"
        value="x"
        diagnostics={[
          { message: 'Unknown name.', line: 2, column: 5 },
          { message: 'Unused value.', line: 3, severity: 'warning' },
          { message: 'Something is off.' },
        ]}
      />,
    );
    const list = container.querySelector('.ui-code-editor__diagnostics');
    expect(list).toHaveAttribute('aria-live', 'polite');
    const items = [...container.querySelectorAll('.ui-code-editor__diagnostic')];
    expect(items.map((item) => item.textContent)).toEqual([
      '2:5 Unknown name.',
      '3 Unused value.',
      'Something is off.',
    ]);
    expect(items.map((item) => item.getAttribute('data-severity'))).toEqual([
      'error',
      'warning',
      'error',
    ]);
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-describedby', `hint ${list?.id}`);
    expectHooksMatchSpec(container, 'CODE-EDITOR', { slots: ['diagnostics', 'diagnostic'] });
  });

  it('UIC-CODE-EDITOR-3.1 keeps an empty diagnostics list out of the description', () => {
    const { container } = render(
      <CodeEditor variant="surface" aria-label="Source" value="x" diagnostics={[]} />,
    );
    expect(container.querySelector('.ui-code-editor__diagnostics')).toBeEmptyDOMElement();
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
  });

  it('UIC-CODE-EDITOR-3.1 leaves the list out with listDiagnostics false and keeps the marks', () => {
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value="x = y"
        lineNumbers
        listDiagnostics={false}
        diagnostics={[{ message: 'Unknown name.', line: 1, column: 5 }]}
      />,
    );
    expect(container.querySelector('.ui-code-editor__diagnostics')).toBeNull();
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
    expect(container.querySelector('.ui-code-editor__mark')).toHaveTextContent('y');
    expect(container.querySelector('.ui-code-editor__line')).toHaveAttribute(
      'data-severity',
      'error',
    );
    expect(container.querySelector('.ui-code-editor__announcement')).not.toBeNull();
  });

  it('UIC-CODE-EDITOR-3.2 is invalid while an error is reported, by a diagnostic or the caller', () => {
    const { container, rerender } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value="x"
        diagnostics={[{ message: 'Bad.' }]}
      />,
    );
    expect(root(container)).toHaveAttribute('data-invalid', 'true');
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    rerender(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value="x"
        diagnostics={[{ message: 'Odd.', severity: 'warning' }]}
      />,
    );
    expect(root(container)).not.toHaveAttribute('data-invalid');
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    rerender(<CodeEditor variant="surface" aria-label="Source" value="x" isInvalid />);
    expect(root(container)).toHaveAttribute('data-invalid', 'true');
    expectHooksMatchSpec(container, 'CODE-EDITOR');
  });

  it('UIC-CODE-EDITOR-3.3 marks the worst severity of each line in the gutter', () => {
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value={'a\nb\nc'}
        lineNumbers
        diagnostics={[
          { message: 'Odd.', line: 1, severity: 'warning' },
          { message: 'Bad.', line: 1 },
          { message: 'Odd.', line: 2, severity: 'warning' },
          { message: 'Bad.', line: 3 },
          { message: 'Odd.', line: 3, severity: 'warning' },
        ]}
      />,
    );
    const lines = [...container.querySelectorAll('.ui-code-editor__line')];
    expect(lines.map((line) => line.getAttribute('data-severity'))).toEqual([
      'error',
      'warning',
      'error',
    ]);
    expectHooksMatchSpec(container, 'CODE-EDITOR');
  });

  it('UIC-CODE-EDITOR-4.1 completes the word before the caret with the labels that extend it', () => {
    expect(findCompletionQuery('let x = fruit.ap', 16)).toBe('fruit.ap');
    expect(findCompletionQuery('let x = fruit.ap', 9)).toBe('f');
    expect(findCompletionQuery('call(', 5)).toBe('');
    expect(findCompletionQuery('$el', 3)).toBe('$el');
    expect(findCompletionQuery('x = 9abc', 8)).toBe('abc');
    expect(findCompletionQuery('x = 1.5', 7)).toBe('');
    // Only the run before the caret is read: a long word ending in a non-word character costs one
    // pass, where trying every start in it would take minutes.
    const long = `${'a'.repeat(100_000)}-`;
    const started = performance.now();
    expect(findCompletionQuery(long, long.length)).toBe('');
    expect(performance.now() - started).toBeLessThan(1000);
    expect(matchCompletions(vocabulary, 'FRUIT.AP').map(({ label }) => label)).toEqual([
      'fruit.apple',
      'fruit.apricot',
    ]);
    expect(matchCompletions(vocabulary, 'city')).toEqual([]);
    expect(matchCompletions(vocabulary, 'frba').map(({ label }) => label)).toEqual([
      'fruit.banana',
    ]);
  });

  it('UIC-CODE-EDITOR-4.2 UIC-COMPLETION-LIST-2.6 drops completions for source the host replaced', async () => {
    const { source, answer } = createDeferredCompletions();
    const changes: string[] = [];
    let view: RenderResult | undefined;
    const show = (value: string) => {
      const editor = (
        <CodeEditor
          variant="surface"
          aria-label="Source"
          value={value}
          onChange={(next) => changes.push(next)}
          completions={source}
        />
      );
      if (view) view.rerender(editor);
      else view = render(editor);
    };
    await expectReplacedValueDropsCompletions({ show, answer, changes: () => changes });
  });

  it('UIC-CODE-EDITOR-4.2 UIC-COMPLETION-LIST-2.7 drops completions from a source the host replaced', async () => {
    const changes: string[] = [];
    let view: RenderResult | undefined;
    const show = (completions: Completions) => {
      const editor = (
        <CodeEditor
          variant="surface"
          aria-label="Source"
          value="a"
          onChange={(next) => changes.push(next)}
          completions={completions}
        />
      );
      if (view) view.rerender(editor);
      else view = render(editor);
    };
    await expectReplacedSourceDropsCompletions({ show, changes: () => changes });
  });

  it('UIC-CODE-EDITOR-4.2 opens the completion list as the reader types and ties it to the input', async () => {
    const user = userEvent.setup();
    render(<Editor completions={vocabulary} />);
    const input = screen.getByRole('textbox', { name: 'Source' });
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).toHaveAttribute('aria-haspopup', 'listbox');
    expect(input).not.toHaveAttribute('role');
    expect(input).not.toHaveAttribute('aria-controls');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    await user.type(input, 'fruit.a');
    const list = await screen.findByRole('listbox', { name: 'Suggestions' });
    expect(input).toHaveAttribute('aria-controls', list.id);
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'fruit.apple A crisp fruit',
      'fruit.apricot',
      'fruit.banana',
    ]);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]).toHaveAttribute('data-focused', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', options[0]?.id);
    expect(input).toHaveFocus();
    expectHooksMatchSpec(document.body, 'CODE-EDITOR', {
      slots: ['caret', 'popover'],
    });
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', {
      slots: ['listbox', 'option', 'label', 'description'],
    });
  });

  it('UIC-CODE-EDITOR-4.3 moves through the list with the arrow keys and closes it with Escape', async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn();
    render(<Editor completions={vocabulary} onKeyDown={onKeyDown} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 'fruit.');
    await screen.findByRole('listbox');
    onKeyDown.mockClear();
    expect(active()).toContain('fruit.apple');
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe('fruit.apricot');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(active()).toContain('fruit.apple');
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe('fruit.banana');
    expect(onKeyDown).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveValue('fruit.');
    await user.keyboard('b');
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'fruit.banana',
    ]);
  });

  it('UIC-CODE-EDITOR-4.3 activates an option under the pointer and inserts it on press without moving focus', async () => {
    const user = userEvent.setup();
    render(<Editor completions={vocabulary} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 'fruit.');
    const banana = await screen.findByRole('option', { name: 'fruit.banana' });
    await user.hover(banana);
    expect(banana).toHaveAttribute('aria-selected', 'true');
    await user.click(banana);
    expect(input).toHaveValue('fruit.banana');
    expect(input).toHaveFocus();
  });

  it('UIC-CODE-EDITOR-4.4 replaces the word with the completion and leaves the caret after it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Editor initialValue=" + 1" completions={vocabulary} onChange={onChange} />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox');
    await user.click(input);
    await user.keyboard('{Home}fruit.apr');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('fruit.apricot + 1');
    expect(onChange).toHaveBeenLastCalledWith('fruit.apricot + 1');
    expect(input.selectionStart).toBe('fruit.apricot'.length);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{End}{Enter}');
    expect(input).toHaveValue('fruit.apricot + 1\n');
    await user.type(input, 'ci');
    await screen.findByRole('listbox');
    await user.keyboard('{Tab}');
    expect(input).toHaveValue('fruit.apricot + 1\ncity');
  });

  it('UIC-CODE-EDITOR-4.5 shows the list in a non-modal popover on the dropdown layer at the caret', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor completions={vocabulary} />);
    await user.type(screen.getByRole('textbox'), 'fruit.');
    await screen.findByRole('listbox');
    const popover = document.querySelector<HTMLElement>('.ui-code-editor__popover');
    expect(popover?.style.zIndex).toBe('130');
    expect(popover).not.toHaveAttribute('role', 'dialog');
    const caret = container.querySelector('.ui-code-editor__highlight .ui-code-editor__caret');
    expect(caret?.previousSibling?.textContent).toBe('fruit.');
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(container.querySelector('.ui-code-editor__caret')).toBeNull();
  });

  it('UIC-CODE-EDITOR-5.1 UIC-COMPOSITION-2.2 runs a callback ref cleanup once per attachment', () => {
    const attached: Array<HTMLTextAreaElement | null> = [];
    const cleanup = vi.fn();
    const callbackRef = (node: HTMLTextAreaElement | null) => {
      attached.push(node);
      return cleanup;
    };
    const { unmount } = render(
      <StrictMode>
        <CodeEditor variant="surface" aria-label="Source" value="text" ref={callbackRef} />
      </StrictMode>,
    );
    expect(attached).toContain(screen.getByRole('textbox'));
    unmount();
    expect(cleanup).toHaveBeenCalledTimes(attached.length);
    expect(attached).not.toContain(null);
  });

  it('UIC-CODE-EDITOR-5.1 puts the id and ref on the input and the class and data attributes on the root', () => {
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value=""
        id="source"
        ref={ref}
        className="caller"
        data-testid="probe"
        data-size="xl"
      />,
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('id', 'source');
    expect(ref.current).toBe(input);
    expect(root(container)).toHaveClass('ui-code-editor', 'caller');
    expect(root(container)).toHaveAttribute('data-testid', 'probe');
    expect(root(container)).toHaveAttribute('data-size', 'md');
    expect(input).not.toHaveAttribute('data-testid');
    act(() => input.focus());
    expect(input).toHaveAttribute('data-focused', 'true');
    expectHooksMatchSpec(container, 'CODE-EDITOR', { callerAttributes: ['data-testid'] });
  });
});

describe('CodeEditor on one line', () => {
  it('UIC-CODE-EDITOR-1.7 leaves Enter to the caller and turns line breaks into spaces', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <Editor
        multiline={false}
        wrap="soft"
        initialValue="fruit"
        onChange={onChange}
        onKeyDown={onKeyDown}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Source' });
    expect(input).toHaveAttribute('aria-multiline', 'false');
    expect(input).toHaveAttribute('rows', '1');
    expect(input).toHaveAttribute('wrap', 'off');
    const root = input.closest('.ui-code-editor');
    expect(root).toHaveAttribute('data-single-line', 'true');
    expect(root).toHaveAttribute('data-wrap', 'off');
    await user.click(input);
    await user.keyboard('{End}{Enter}');
    expect(input).toHaveValue('fruit');
    expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Enter' }));
    await user.paste('\napple\r\npear');
    expect(onChange).toHaveBeenLastCalledWith('fruit apple pear');
    expectHooksMatchSpec(document.body, 'CODE-EDITOR');
  });

  it('UIC-CODE-EDITOR-1.7 keeps the caret after text with line breaks pasted mid-line', async () => {
    const user = userEvent.setup();
    render(<Editor multiline={false} initialValue="fruit pie" />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Source' });
    await user.click(input);
    input.setSelectionRange(5, 5);
    await user.paste('\napple\npear');
    expect(input).toHaveValue('fruit apple pear pie');
    expect([input.selectionStart, input.selectionEnd]).toEqual([16, 16]);
    await user.keyboard('s');
    expect(input).toHaveValue('fruit apple pears pie');
  });

  for (const lock of ['isReadOnly', 'isDisabled'] as const) {
    const state = lock === 'isReadOnly' ? 'read-only' : 'disabled';
    it(`UIC-CODE-EDITOR-1.7 refuses text with line breaks pasted into a ${state} one-line editor`, async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <Editor multiline={false} initialValue="abc" onChange={onChange} {...{ [lock]: true }} />,
      );
      const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Source' });
      // The paste event still reaches a locked text area, as browsers fire it there too.
      input.focus();
      input.setSelectionRange(1, 1);
      await user.paste('x\ny');
      expect(onChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('abc');
    });
  }

  it('UIC-CODE-EDITOR-1.7 breaks lines on Enter by default', async () => {
    const user = userEvent.setup();
    render(<Editor initialValue="fruit" />);
    const input = screen.getByRole('textbox', { name: 'Source' });
    expect(input).not.toHaveAttribute('aria-multiline');
    expect(input.closest('.ui-code-editor')).not.toHaveAttribute('data-single-line');
    await user.click(input);
    await user.keyboard('{End}{Enter}');
    expect(input).toHaveValue('fruit\n');
  });

  it('UIC-CODE-EDITOR-12.3 watches each drawn chunk of the copy with the observers of the window it is drawn in', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const view = frame.contentWindow;
    if (!view) throw new Error('The frame has no window.');
    const observed: Element[] = [];
    Object.assign(view, {
      ResizeObserver: class {
        observe(target: Element) {
          observed.push(target);
        }
        unobserve() {}
        disconnect() {}
      },
    });
    try {
      render(
        createPortal(
          <CodeEditor
            variant="surface"
            aria-label="Source"
            value={'one\ntwo'}
            diagnostics={[{ message: 'Odd.', line: 2 }]}
          />,
          view.document.body,
        ),
      );
      // Each chunk of the drawn copy is watched for lines that wrap anew.
      const chunks = [
        ...(view.document.querySelector('.ui-code-editor__highlight')?.children ?? []),
      ];
      expect(chunks.length).toBeGreaterThan(0);
      for (const chunk of chunks) expect(observed).toContain(chunk);
    } finally {
      frame.remove();
    }
  });

  it('UIC-CODE-EDITOR-1.11 lays the source out left to right on a right-to-left page', () => {
    const { container } = render(
      <div dir="rtl">
        <CodeEditor variant="surface" aria-label="Source" value={'{ "count": 12 }'} lineNumbers />
      </div>,
    );
    const surface = container.querySelector('.ui-code-editor__surface');
    expect(surface).toHaveAttribute('dir', 'ltr');
    expect(surface).toContainElement(screen.getByRole('textbox', { name: 'Source' }));
    expect(surface).toContainElement(container.querySelector('.ui-code-editor__gutter'));
  });
});

/** The digits the gutter publishes for a source. */
const readLineDigits = (value: string, firstLineNumber?: number) => {
  const { container, unmount } = render(
    <CodeEditor
      variant="surface"
      aria-label="Source"
      value={value}
      lineNumbers
      firstLineNumber={firstLineNumber}
    />,
  );
  const gutter = container.querySelector<HTMLElement>('.ui-code-editor__gutter');
  const published = gutter?.style.getPropertyValue('--ui-code-editor-line-digits');
  unmount();
  return published;
};

it('UIC-CODE-EDITOR-2.1 publishes the digits of the last line number on the gutter', () => {
  expect(readLineDigits('a\n'.repeat(98))).toBe('2');
  expect(readLineDigits('a\nb', 999)).toBe('4');
  expect(readLineDigits('a\nb', 99_999)).toBe('6');
});
