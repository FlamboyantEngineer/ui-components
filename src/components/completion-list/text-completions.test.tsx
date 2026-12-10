import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { requireDefined } from '../../utils/require-defined.js';
import { TextField, type TextFieldType } from '../text-field/text-field.js';
import {
  type Completion,
  type CompletionsModel,
  type CompletionSource,
  ControlCompletionList,
  matchCompletions,
  scoreCompletion,
  useTextCompletions,
} from './completion-list.js';

const fruit: Completion[] = [
  { label: 'apple', insertText: 'apple pie' },
  { label: 'apricot' },
  { label: 'banana' },
];

/** A plain text area with completions, as a text control would wire them. */
function Notes({
  completions,
  isLocked = false,
  onKeyDown,
  onModel,
  onInsert,
}: {
  completions: readonly Completion[] | CompletionSource | undefined;
  isLocked?: boolean;
  onKeyDown?: () => void;
  onModel?: (model: CompletionsModel) => void;
  onInsert?: (value: string) => void;
}) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { model, listId, inputProps } = useTextCompletions({
    completions,
    inputRef,
    isLocked,
    setValue: (next) => {
      onInsert?.(next);
      setValue(next);
    },
  });
  onModel?.(model);
  return (
    <>
      <textarea
        {...inputProps}
        ref={inputRef}
        aria-label="Notes"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          model.track('input');
        }}
        onKeyDown={(event) => {
          if (!model.handleKeyDown(event) && !model.revealOnTab(event)) onKeyDown?.();
        }}
        onBlur={() => model.close()}
      />
      <button type="button">Next</button>
      <ControlCompletionList
        model={model}
        listId={listId}
        anchorRef={inputRef}
        className="ui-probe"
      />
    </>
  );
}

const input = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' });
const optionTexts = () => screen.queryAllByRole('option').map((option) => option.textContent);

afterEach(() => {
  Reflect.deleteProperty(document, 'execCommand');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const throwing: CompletionSource = ({ query }) => {
  if (query === 'ba') throw new Error('Offline');
  return fruit;
};

const active = () => screen.getByRole('option', { selected: true }).textContent;

const labels = (query: string) => matchCompletions(fruit, query).map(({ label }) => label);

describe('Completions engine', () => {
  it('UIC-COMPLETION-LIST-2.1 ranks prefixes first, then word starts, leaving out an exact label', () => {
    expect(scoreCompletion('Maria Santos', 'mar')).toBe(0);
    expect(scoreCompletion('Maria Santos', 'san')).toBe(1);
    expect(scoreCompletion('Maria Santos', 'msa')).toBe(2);
    expect(scoreCompletion('Maria Santos', 'aria')).toBeNull();
    expect(labels('ap')).toEqual(['apple', 'apricot']);
    expect(labels('apple')).toEqual([]);
    expect(labels('')).toEqual(['apple', 'apricot', 'banana']);
  });

  it('UIC-COMPLETION-LIST-2.1 ranks a later word prefix as a word prefix when an earlier word shares its first letter', () => {
    expect(scoreCompletion('new_name', 'na')).toBe(1);
    expect(scoreCompletion('new_name_number', 'nu')).toBe(1);
    expect(scoreCompletion('new_name', 'nwa')).toBe(3);
    const labels = matchCompletions([{ label: 'new_name' }, { label: 'first_name' }], 'na');
    expect(labels.map(({ label }) => label)).toEqual(['new_name', 'first_name']);
  });

  it('UIC-COMPLETION-LIST-2.2 UIC-COMPLETION-LIST-2.4 completes the word before the caret from a vocabulary', async () => {
    const user = userEvent.setup();
    render(<Notes completions={fruit} />);
    expect(input()).toHaveAttribute('aria-autocomplete', 'list');
    expect(input()).toHaveAttribute('aria-haspopup', 'listbox');
    expect(input()).not.toHaveAttribute('aria-controls');
    await user.click(input());
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('I like ap');
    const list = await screen.findByRole('listbox', { name: 'Suggestions' });
    expect(optionTexts()).toEqual(['apple', 'apricot']);
    expect(input()).toHaveAttribute('aria-controls', list.id);
    expect(input()).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0]?.id);
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('I like apple pie');
    expect(input().selectionStart).toBe('I like apple pie'.length);
    expect(input()).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).not.toHaveAttribute('aria-activedescendant');
  });

  it('UIC-COMPLETION-LIST-2.2 asks a source and replaces the range it names, filtered or as given', async () => {
    const user = userEvent.setup();
    const source = vi.fn<CompletionSource>(({ value, caret }) => {
      const at = value.lastIndexOf('#', caret - 1);
      if (at === -1) return [];
      return { from: at, filter: false, options: [{ label: '#12', insertText: 'Requirement 12' }] };
    });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('See #9');
    expect(source).toHaveBeenLastCalledWith({
      value: 'See #9',
      caret: 6,
      query: '9',
      isExplicit: false,
    });
    await waitFor(() => expect(optionTexts()).toEqual(['#12']));
    await user.keyboard('{Tab}');
    expect(input()).toHaveValue('See Requirement 12');
  });

  it('UIC-COMPLETION-LIST-2.2 UIC-COMPLETION-LIST-2.7 treats a source that throws as one that rejects', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Notes completions={throwing} />);
    await user.click(input());
    await user.keyboard('ap');
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    await user.keyboard(' ba');
    expect(input()).toHaveValue('ap ba');
    await user.keyboard('n');
    await waitFor(() => expect(optionTexts()).toEqual(['banana']));
    // A replaced source is asked again from an effect: its throw stays inside the lookup.
    rerender(
      <Notes
        completions={() => {
          throw new Error('Offline');
        }}
      />,
    );
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    await user.keyboard('a');
    expect(input()).toHaveValue('ap bana');
  });

  it('UIC-COMPLETION-LIST-2.2 shows only the latest answer and nothing for a locked control', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    const { unmount } = render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('ap');
    await act(async () => answers.at(-1)?.([{ label: 'apricot' }]));
    await waitFor(() => expect(optionTexts()).toEqual(['apricot']));
    await act(async () => answers.at(-2)?.([{ label: 'apple' }]));
    await waitFor(() => expect(optionTexts()).toEqual(['apricot']));
    unmount();
    render(<Notes completions={fruit} isLocked />);
    await user.click(input());
    await user.keyboard('ap{Control>} {/Control}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.2 keeps an open list, narrowed to the typed text, while a source answers a later edit', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('a');
    await act(async () => answers.at(-1)?.(fruit));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    const list = screen.getByRole('listbox');
    await user.keyboard('pr');
    expect(input()).toHaveAttribute('aria-controls', list.id);
    expect(optionTexts()).toEqual(['apricot']);
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('apricot');
  });

  it('UIC-COMPLETION-LIST-2.2 keeps a list a source matched itself as given while it answers a later edit', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    // Replaces from the start, so the typed text never matches the labels: as a trigger's `@`.
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      }).then((options) => ({
        options,
        from: 0,
        filter: false,
      }));
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('@');
    await act(async () => answers.at(-1)?.(fruit));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot', 'banana']));
    const list = screen.getByRole('listbox');
    await user.keyboard('a');
    expect(screen.getByRole('listbox')).toBe(list);
    expect(optionTexts()).toEqual(['apple', 'apricot', 'banana']);
    await act(async () => answers.at(-1)?.(fruit.slice(0, 2)));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
  });

  it('UIC-COMPLETION-LIST-2.2 UIC-COMPLETION-LIST-2.3 keeps the option the reader moved to when the pending answer comes', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('a');
    await act(async () => answers.at(-1)?.(fruit));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    await user.keyboard('p{ArrowDown}');
    expect(screen.getByRole('option', { name: 'apricot' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await act(async () => answers.at(-1)?.(fruit.map((option) => ({ ...option }))));
    expect(screen.getByRole('option', { name: 'apricot' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('apricot');
  });

  it('UIC-COMPLETION-LIST-2.2 keeps an explicitly selected first option when the pending answer reorders it', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise((resolve) => {
        answers.push(resolve);
      });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('a');
    await act(async () => answers.at(-1)?.(fruit));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    await user.keyboard('p{ArrowDown}{ArrowDown}');
    expect(active()).toBe('apple');
    await act(async () => answers.at(-1)?.([...fruit].reverse()));
    expect(optionTexts()).toEqual(['apricot', 'apple']);
    expect(active()).toBe('apple');
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('apple pie');
  });

  it.each(['rejects', 'throws'])(
    'UIC-COMPLETION-LIST-2.2 hides the options kept while pending when the next lookup %s',
    async (failure) => {
      const user = userEvent.setup();
      const pending: Array<{
        resolve: (options: Completion[]) => void;
        reject: (error: Error) => void;
      }> = [];
      const source: CompletionSource = ({ query }) => {
        if (failure === 'throws' && query === 'al') throw new Error('Offline');
        return new Promise<Completion[]>((resolve, reject) => {
          pending.push({ resolve, reject });
        });
      };
      render(<Notes completions={source} />);
      await user.click(input());
      await user.keyboard('a');
      await act(async () => pending.at(-1)?.resolve([{ label: 'alpha' }]));
      await waitFor(() => expect(optionTexts()).toEqual(['alpha']));
      await user.keyboard('l');
      if (failure === 'rejects') {
        // Kept while the answer is on its way, then gone when it fails.
        expect(optionTexts()).toEqual(['alpha']);
        await act(async () => pending.at(-1)?.reject(new Error('Offline')));
      }
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      await user.keyboard('p');
      expect(input()).toHaveValue('alp');
      await act(async () => pending.at(-1)?.resolve([{ label: 'alpine' }]));
      await waitFor(() => expect(optionTexts()).toEqual(['alpine']));
    },
  );

  it('UIC-COMPLETION-LIST-2.2 lets an older lookup fail without hiding a newer answer', async () => {
    const user = userEvent.setup();
    const pending: Array<{
      resolve: (options: Completion[]) => void;
      reject: (error: Error) => void;
    }> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve, reject) => {
        pending.push({ resolve, reject });
      });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('a');
    const older = requireDefined(pending.at(-1));
    await user.keyboard('l');
    await act(async () => pending.at(-1)?.resolve([{ label: 'alpha' }]));
    await waitFor(() => expect(optionTexts()).toEqual(['alpha']));
    await act(async () => older.reject(new Error('Offline')));
    expect(optionTexts()).toEqual(['alpha']);
  });

  it('UIC-COMPLETION-LIST-2.2 discards a pending answer when locked and requires a new lookup after unlocking', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    const { rerender } = render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('ap');
    const pending = answers.at(-1);
    rerender(<Notes completions={source} isLocked />);
    await act(async () => pending?.([{ label: 'apple' }]));
    rerender(<Notes completions={source} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{Control>} {/Control}');
    await act(async () => answers.at(-1)?.([{ label: 'apricot' }]));
    await waitFor(() => expect(optionTexts()).toEqual(['apricot']));
  });

  it('UIC-COMPLETION-LIST-2.8 lets Tab leave once a lock or a removed source drops a pending lookup', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    const { rerender } = render(<Notes completions={source} />);
    for (const drop of [{ completions: source, isLocked: true }, { completions: undefined }]) {
      await user.click(input());
      await user.keyboard('{Control>}a{/Control}{Backspace}ap');
      const pending = answers.at(-1);
      rerender(<Notes {...drop} />);
      await act(async () => pending?.([{ label: 'apple' }]));
      rerender(<Notes completions={() => []} />);
      // No answer is on its way, and the place at the caret has no options: Tab leaves.
      await user.tab();
      expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
      rerender(<Notes completions={source} />);
    }
  });

  it('UIC-COMPLETION-LIST-2.2 discards pending answers when completions are removed', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    const { rerender } = render(<Notes completions={source} />);
    await user.type(input(), 'ap');
    rerender(<Notes completions={undefined} />);
    await act(async () => answers.at(-1)?.([{ label: 'apple' }]));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    rerender(<Notes completions={source} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{Control>} {/Control}');
    await act(async () => answers.at(-1)?.([{ label: 'apricot' }]));
    expect(await screen.findByRole('option', { name: 'apricot' })).toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.4 refuses a captured insertion after completions are removed', async () => {
    const user = userEvent.setup();
    let model: CompletionsModel | undefined;
    const onInsert = vi.fn();
    const onModel = (current: CompletionsModel) => (model = current);
    const { rerender } = render(
      <Notes completions={fruit} onInsert={onInsert} onModel={onModel} />,
    );
    await user.type(input(), 'ap');
    const choose = requireDefined(model).apply;
    const option = requireDefined(requireDefined(model).options[0]);
    rerender(<Notes completions={undefined} onInsert={onInsert} onModel={onModel} />);
    act(() => choose(option));
    expect(onInsert).not.toHaveBeenCalled();
    expect(input()).toHaveValue('ap');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.2 UIC-COMPLETION-LIST-2.4 refuses a captured insertion callback after locking and keeps the old list closed', async () => {
    const user = userEvent.setup();
    let model: CompletionsModel | undefined;
    const onModel = (current: CompletionsModel) => (model = current);
    const onInsert = vi.fn();
    const props = { completions: fruit, onModel, onInsert };
    const { rerender } = render(<Notes {...props} />);
    await user.click(input());
    await user.keyboard('ap');
    const choose = requireDefined(model).apply;
    const option = requireDefined(requireDefined(model).options[0]);
    rerender(<Notes {...props} isLocked />);
    act(() => choose(option));
    expect(onInsert).not.toHaveBeenCalled();
    expect(input()).toHaveValue('ap');
    rerender(<Notes {...props} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.4 inserts only once when a callback is repeated before the next render', async () => {
    const user = userEvent.setup();
    let model: CompletionsModel | undefined;
    const onInsert = vi.fn();
    render(
      <Notes completions={fruit} onInsert={onInsert} onModel={(current) => (model = current)} />,
    );
    await user.click(input());
    await user.keyboard('ap');
    const choose = requireDefined(model).apply;
    const option = requireDefined(requireDefined(model).options[0]);
    act(() => {
      choose(option);
      choose(option);
    });
    expect(onInsert).toHaveBeenCalledExactlyOnceWith('apple pie');
    expect(input()).toHaveValue('apple pie');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.3 moves with the arrows, closes with Escape and keeps used keys from the control', async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn();
    render(<Notes completions={fruit} onKeyDown={onKeyDown} />);
    await user.click(input());
    await user.keyboard('{Control>} {/Control}');
    await screen.findByRole('listbox');
    onKeyDown.mockClear();
    expect(active()).toBe('apple');
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe('apricot');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(active()).toBe('apple');
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe('banana');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onKeyDown).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    await user.keyboard('a');
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });

  it('UIC-COMPLETION-LIST-2.3 shows nothing after a bare caret move and follows the caret into a word', async () => {
    const user = userEvent.setup();
    render(<Notes completions={fruit} />);
    await user.click(input());
    await user.keyboard('ban ');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(optionTexts()).toEqual(['banana']));
    await user.keyboard('{End}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.4 inserts as a browser edit when the browser offers one', async () => {
    const user = userEvent.setup();
    const execCommand = vi.fn((command: string, _ui?: boolean, text?: string) => {
      const control = elementOf(document.activeElement, 'HTMLTextAreaElement');
      control.setRangeText(text ?? '', control.selectionStart, control.selectionEnd, 'end');
      control.dispatchEvent(new Event('input', { bubbles: true }));
      return command === 'insertText';
    });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    render(<Notes completions={fruit} />);
    await user.click(input());
    await user.keyboard('ba');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}');
    expect(execCommand).toHaveBeenCalledWith('insertText', false, 'banana');
    expect(input()).toHaveValue('banana');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    Reflect.deleteProperty(document, 'execCommand');
  });

  it('UIC-COMPLETION-LIST-2.4 reports a browser edit once when the field rewrites it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (_command: string, _ui: boolean, text: string) => {
        const control = elementOf(document.activeElement, 'HTMLInputElement');
        control.setRangeText(text, control.selectionStart ?? 0, control.selectionEnd ?? 0, 'end');
        control.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      },
    });
    render(
      <TextField
        label="Fruit"
        defaultValue="ap"
        completions={fruit}
        maxLength={4}
        transformInput={(value) => value.toUpperCase()}
        onChange={onChange}
      />,
    );
    const field = screen.getByRole('textbox', { name: 'Fruit' });
    await user.click(field);
    await user.keyboard('{End}{Control>} {/Control}');
    await screen.findByRole('option', { name: 'apple' });
    await user.keyboard('{Enter}');
    expect(field).toHaveValue('APPLE PIE');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('APPLE PIE');
  });

  it.each<TextFieldType>(['email', 'url', 'tel', 'search', 'password', 'text'])(
    'UIC-COMPLETION-LIST-2.4 inserts a completion into the %s field',
    async (type) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <TextField
          label="Address"
          type={type}
          defaultValue="a"
          completions={[{ label: 'alice@example.com' }]}
          onChange={onChange}
        />,
      );
      const field = screen.getByLabelText<HTMLInputElement>('Address');
      await user.click(field);
      await user.keyboard('{End}{Control>} {/Control}');
      await screen.findByRole('listbox');
      await user.keyboard('{Enter}');
      expect(field).toHaveValue('alice@example.com');
      expect(onChange).toHaveBeenLastCalledWith('alice@example.com');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    },
  );

  it('UIC-COMPLETION-LIST-2.8 inserts by key only an option on screen', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Notes completions={fruit} />);
    await user.click(input());
    // Typed in one go, the Enter comes before the list has shown: it waits instead of inserting.
    await user.keyboard('ba{Enter}');
    expect(input()).toHaveValue('ba');
    expect(input()).toHaveFocus();
    await act(async () => vi.advanceTimersByTimeAsync(32));
    expect(await screen.findByRole('option', { name: 'banana' })).toBeVisible();
    expect(input()).toHaveAttribute('aria-activedescendant');
    await user.keyboard('{Tab}');
    expect(input()).toHaveValue('banana');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMPLETION-LIST-2.8 shows hidden completions on Tab and inserts on the next Tab', async () => {
    const user = userEvent.setup();
    render(<Notes completions={fruit} />);
    await user.click(input());
    await user.keyboard('ap');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{Tab}');
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('ap');
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    await user.keyboard('{Tab}');
    expect(input()).toHaveValue('apple pie');
    // Nothing completes the word now, so Tab moves focus.
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('UIC-COMPLETION-LIST-2.8 leaves Shift+Tab and Tab with nothing to complete to focus', async () => {
    const user = userEvent.setup();
    render(<Notes completions={fruit} />);
    await user.click(input());
    await user.keyboard('ap');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}{Shift>}{Tab}{/Shift}');
    expect(input()).not.toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(input());
    await user.keyboard('{Control>}a{/Control}{Backspace}zz{Tab}');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('UIC-COMPLETION-LIST-2.8 holds Tab for a pending answer, and Escape drops it', async () => {
    const user = userEvent.setup();
    const answers: Array<(options: Completion[]) => void> = [];
    const source: CompletionSource = () =>
      new Promise<Completion[]>((resolve) => {
        answers.push(resolve);
      });
    render(<Notes completions={source} />);
    await user.click(input());
    await user.keyboard('a{Tab}');
    expect(input()).toHaveFocus();
    await act(async () => answers.at(-1)?.(fruit));
    await waitFor(() => expect(optionTexts()).toEqual(['apple', 'apricot']));
    expect(input()).toHaveValue('a');
    await user.keyboard('{Escape}b{Escape}');
    await act(async () => answers.at(-1)?.([{ label: 'abacus' }]));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    // A source that answers later is asked by typing, not by Tab: with nothing pending, Tab leaves.
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('UIC-COMPLETION-LIST-2.4 inserts a pressed completion into an email field', async () => {
    const user = userEvent.setup();
    render(
      <TextField
        label="Email"
        type="email"
        defaultValue="a"
        completions={[{ label: 'alice@example.com' }, { label: 'ada@example.com' }]}
      />,
    );
    const field = screen.getByRole('textbox', { name: 'Email' });
    await user.click(field);
    await user.keyboard('{Control>} {/Control}');
    await user.click(await screen.findByRole('option', { name: 'ada@example.com' }));
    expect(field).toHaveValue('ada@example.com');
  });

  it('UIC-COMPLETION-LIST-2.4 replaces the whole value as one browser edit in a field without a caret', async () => {
    const user = userEvent.setup();
    const execCommand = vi.fn((command: string, _ui?: boolean, text?: string) => {
      const control = elementOf(document.activeElement, 'HTMLInputElement');
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setValue?.call(control, text ?? '');
      control.dispatchEvent(new Event('input', { bubbles: true }));
      return command === 'insertText';
    });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    render(
      <TextField
        label="Email"
        type="email"
        defaultValue="team a"
        completions={[{ label: 'alice@example.com' }]}
      />,
    );
    const field = screen.getByRole('textbox', { name: 'Email' });
    await user.click(field);
    await user.keyboard('{Control>} {/Control}');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}');
    expect(execCommand).toHaveBeenCalledWith('insertText', false, 'team alice@example.com');
    expect(field).toHaveValue('team alice@example.com');
    Reflect.deleteProperty(document, 'execCommand');
  });

  it('UIC-COMPLETION-LIST-2.2 reads the word before the caret in linear time after one long token', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    const source: CompletionSource = ({ query }) => {
      seen.push(query);
      return [];
    };
    render(<Notes completions={source} />);
    await user.click(input());
    await user.paste(`${'a'.repeat(50_000)} b`);
    const started = performance.now();
    // Each caret move looks up the word before the caret, inside or right after the long token.
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(performance.now() - started).toBeLessThan(1000);
    expect(seen.at(-1)).toMatch(/^a{49000,}$/);
  });
});
