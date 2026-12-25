import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { CodeEditor, type CodeEditorSurfaceProps } from './code-editor.js';

function Editor({
  initialValue = '',
  ...props
}: Omit<CodeEditorSurfaceProps, 'value' | 'variant'> & { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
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
      <button type="button">After</button>
    </>
  );
}

function input() {
  return screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Source' });
}

/** The text area's text with `|` at the caret, or `[` and `]` around the selection. */
function marked() {
  const { value, selectionStart: start, selectionEnd: end } = input();
  if (start === end) return `${value.slice(0, start)}|${value.slice(start)}`;
  return `${value.slice(0, start)}[${value.slice(start, end)}]${value.slice(end)}`;
}

describe('CodeEditor editing keys', () => {
  it('UIC-CODE-EDITOR-6.3 replaces a selection within one line and keeps an outdented caret on its line', async () => {
    const user = userEvent.setup();
    render(<Editor initialValue={'one\n    two'} indentWithTab indent={4} />);
    await user.click(input());
    input().setSelectionRange(6, 6);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(marked()).toBe('one\n|two');
    input().setSelectionRange(4, 7);
    await user.keyboard('{Tab}');
    expect(marked()).toBe('one\n    |');
  });
  it('UIC-CODE-EDITOR-6.4 pairs brackets typed with AltGr, and leaves shortcuts alone', async () => {
    const user = userEvent.setup();
    render(<Editor autoCloseBrackets />);
    await user.click(input());
    // Alt with a bracket is an application's shortcut here: the editor neither types nor takes it.
    await user.keyboard('{Alt>}[[{/Alt}');
    expect(input()).toHaveValue('');
    await user.keyboard('[[');
    expect(marked()).toBe('[|]');
    await user.keyboard('{Control>}{Alt>}{{{/Alt}{/Control}');
    expect(marked()).toBe('[{|}]');
    await user.keyboard('{Control>}{Alt>}}{/Alt}{/Control}');
    expect(marked()).toBe('[{}|]');
    await user.keyboard('{Control>}[[{/Control}');
    expect(input().value).toBe('[{}]');
  });
  it('UIC-CODE-EDITOR-6.1 reports its own edits through onChange and restores their selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Editor initialValue="let a" onChange={onChange} autoCloseBrackets />);
    await user.click(input());
    await user.keyboard('{End}(');
    expect(onChange).toHaveBeenLastCalledWith('let a()');
    expect(marked()).toBe('let a(|)');
  });

  it('UIC-CODE-EDITOR-6.2 keeps the indentation on Enter and opens a block between brackets', async () => {
    const user = userEvent.setup();
    render(<Editor initialValue={'  if (x) {}'} />);
    await user.click(input());
    await user.keyboard('{End}{ArrowLeft}{Enter}');
    expect(marked()).toBe('  if (x) {\n    |\n  }');
    await user.keyboard('a{Enter}');
    expect(marked()).toBe('  if (x) {\n    a\n    |\n  }');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(input().value).toBe('  if (x) {\n    a\n    \n  }');
  });

  it('UIC-CODE-EDITOR-6.3 indents with Tab, outdents with Shift+Tab and leaves after Escape', async () => {
    const user = userEvent.setup();
    render(<Editor initialValue={'one\ntwo'} indentWithTab indent={4} />);
    await user.click(input());
    await user.keyboard('{Control>}a{/Control}{Tab}');
    expect(marked()).toBe('[    one\n    two]');
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(marked()).toBe('[one\ntwo]');
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(input()).toHaveFocus();
    await user.keyboard('{ArrowRight}{Tab}');
    expect(marked()).toBe('one\ntwo |');
    // A modifier pressed on its own keeps what Escape asked for.
    await user.keyboard('{Escape}{CapsLock}{AltGraph}{Tab}');
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('UIC-CODE-EDITOR-6.3 leaves backwards with Shift+Tab right after Escape', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <Editor initialValue="  one" indentWithTab />
      </>,
    );
    await user.click(input());
    await user.keyboard('{Escape}{Shift>}{Tab}{/Shift}');
    expect(input().value).toBe('  one');
    expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
  });

  it('UIC-CODE-EDITOR-6.3 leaves Tab to the browser without indentWithTab', async () => {
    const user = userEvent.setup();
    render(<Editor initialValue="one" />);
    await user.click(input());
    await user.keyboard('{Tab}');
    expect(input().value).toBe('one');
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('UIC-CODE-EDITOR-6.4 pairs brackets and quotes, steps over inserted closers and deletes empty pairs', async () => {
    const user = userEvent.setup();
    render(<Editor autoCloseBrackets />);
    await user.click(input());
    await user.keyboard('call(');
    expect(marked()).toBe('call(|)');
    await user.keyboard('"');
    expect(marked()).toBe('call("|")');
    await user.keyboard('a"');
    expect(marked()).toBe('call("a"|)');
    await user.keyboard(')');
    expect(marked()).toBe('call("a")|');
    await user.keyboard(')');
    expect(marked()).toBe('call("a"))|');
    await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}[[');
    expect(marked()).toBe('call([|]');
    await user.keyboard('{Backspace}');
    expect(marked()).toBe('call(|');
  });

  it('UIC-CODE-EDITOR-6.4 forgets an inserted closer once the caret leaves its pair', async () => {
    const user = userEvent.setup();
    render(<Editor autoCloseBrackets />);
    await user.click(input());
    await user.keyboard('f({End})');
    expect(marked()).toBe('f())|');
    await user.keyboard('{ArrowLeft})');
    expect(marked()).toBe('f())|)');
  });

  it('UIC-CODE-EDITOR-6.4 does not step over an external replacement’s closer at the same offset', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = (value: string) => (
      <CodeEditor
        variant="surface"
        aria-label="Source"
        value={value}
        onChange={onChange}
        autoCloseBrackets
      />
    );
    const { rerender } = render(view(''));
    await user.click(input());
    await user.keyboard('(');
    expect(onChange).toHaveBeenLastCalledWith('()');
    rerender(view('()'));
    expect(marked()).toBe('(|)');
    rerender(view('x)'));
    input().setSelectionRange(1, 1);
    await user.keyboard(')');
    expect(onChange).toHaveBeenLastCalledWith('x))');
  });

  it('UIC-CODE-EDITOR-6.4 wraps a selection and types plainly without autoCloseBrackets', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Editor initialValue="pear" autoCloseBrackets />);
    await user.click(input());
    await user.keyboard('{Control>}a{/Control}[[');
    expect(marked()).toBe('[[pear]]');
    unmount();
    render(<Editor />);
    await user.click(input());
    await user.keyboard('(');
    expect(marked()).toBe('(|');
  });

  it('UIC-CODE-EDITOR-6.1 makes no edits in a read-only editor', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Editor initialValue="a" isReadOnly indentWithTab autoCloseBrackets onChange={onChange} />,
    );
    await user.click(input());
    await user.keyboard('{End}({Enter}');
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('UIC-CODE-EDITOR-6.5 marks the bracket at the caret and its partner while focused', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor initialValue="f(a, [b])" />);
    const brackets = () =>
      [...container.querySelectorAll('.ui-code-editor__bracket')].map((element) => [
        element.textContent,
        element.getAttribute('data-unmatched'),
      ]);
    await user.click(input());
    await user.keyboard('{Home}{ArrowRight}{ArrowRight}');
    expect(brackets()).toEqual([
      ['(', null],
      [')', null],
    ]);
    expectHooksMatchSpec(container, 'CODE-EDITOR', { slots: ['bracket'] });
    await user.keyboard('{ArrowRight}');
    expect(brackets()).toEqual([]);
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(brackets()).toEqual([
      ['[', null],
      [']', null],
    ]);
    await user.tab();
    expect(brackets()).toEqual([]);
  });

  it('UIC-CODE-EDITOR-6.5 marks a bracket without a partner as unmatched', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor initialValue="(fig" />);
    await user.click(input());
    await user.keyboard('{Home}{ArrowRight}');
    const bracket = container.querySelector('.ui-code-editor__bracket');
    expect(bracket).toHaveTextContent('(');
    expect(bracket).toHaveAttribute('data-unmatched', 'true');
    expectHooksMatchSpec(container, 'CODE-EDITOR');
  });
});
