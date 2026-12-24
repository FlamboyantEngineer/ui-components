import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../../test/deferred.js';
import { htmlElement } from '../../../../test/elements.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import type { CallbackResult } from '../../../core/props.js';
import { UiProvider } from '../../../core/provider.js';
import { createMemoryStorage } from '../../../core/storage.js';
import { requireDefined } from '../../../utils/require-defined.js';
import type { MessageComposerMessage } from '../composer-message.js';
import {
  type MessageComposerHandle,
  RichMessageComposer,
  type RichMessageComposerProps,
} from './rich-message-composer.js';

installEditorDom();

const ana = { kind: 'mention', id: 'ana', label: 'Ana Lopez' } as const;
const box = () => screen.getByRole('textbox', { name: 'Message' });

/** Renders a rich composer with its handle, recording its edits and what it sends. */
function renderComposer(props: Partial<RichMessageComposerProps> = {}) {
  const user = userEvent.setup();
  const handle = createRef<MessageComposerHandle>();
  const onChange = vi.fn<(message: MessageComposerMessage) => void>();
  const onSubmit = vi.fn<(message: MessageComposerMessage) => CallbackResult>();
  const view = render(
    <RichMessageComposer handleRef={handle} onChange={onChange} onSubmit={onSubmit} {...props} />,
  );
  /** Inserts a token as a control outside the composer does. */
  const insert = (token: Parameters<MessageComposerHandle['insertToken']>[0] = ana) => {
    let result: ReturnType<MessageComposerHandle['insertToken']> | undefined;
    act(() => {
      result = handle.current?.insertToken(token);
    });
    return result;
  };
  return { ...view, user, handle, onChange, onSubmit, insert };
}

/** Puts the caret after `offset` characters of the first line, as a click there does. */
async function placeCaret(user: ReturnType<typeof userEvent.setup>, offset: number) {
  const line = htmlElement(box().querySelector('p'));
  await user.pointer({ keys: '[MouseLeft]', target: line, offset });
}

describe('RichMessageComposer handle', () => {
  it('UIC-MESSAGE-COMPOSER-4.10 inserts a pill where the caret was before focus left, keeping the text, then focuses the text box', async () => {
    const { user, handle, insert, onChange } = renderComposer();
    await user.click(box());
    await user.keyboard('Please review first');
    await placeCaret(user, 'Please review'.length);
    await user.tab();
    expect(box()).not.toHaveFocus();
    expect(insert()).toBe('inserted');
    expect(box()).toHaveFocus();
    const draft = {
      text: 'Please review @Ana Lopez first',
      tokens: [{ ...ana, start: 14, end: 24 }],
    };
    expect(onChange).toHaveBeenLastCalledWith(draft);
    expect(handle.current?.getDraft()).toEqual(draft);
    // Typing goes on after the pill and its space.
    await user.keyboard('and');
    expect(handle.current?.getDraft().text).toBe('Please review @Ana Lopez andfirst');
  });

  it('UIC-RICH-TEXT-EDITOR-3.5 UIC-MESSAGE-COMPOSER-4.10 inserts where the caret was moved just before focus left, before the engine saw the move', async () => {
    const { user, handle, insert } = renderComposer();
    await user.click(box());
    await user.keyboard('Can  check it?');
    const text = requireDefined(box().querySelector('p')?.firstChild);
    // The browser moves the caret, then focus leaves before the selection change reaches the engine.
    act(() => {
      document.getSelection()?.collapse(text, 'Can '.length);
      box().blur();
    });
    expect(box()).not.toHaveFocus();
    expect(insert()).toBe('inserted');
    expect(handle.current?.getDraft().text).toBe('Can @Ana Lopez check it?');
  });

  it('UIC-MESSAGE-COMPOSER-4.10 inserts at the end of the draft when the text box has had no caret, and separates the pill from a word', () => {
    const { insert, handle } = renderComposer({
      defaultValue: { text: 'Look at', tokens: [] },
    });
    expect(insert()).toBe('inserted');
    expect(insert({ kind: 'mention', id: 'jon', label: 'Jon Berg' })).toBe('inserted');
    expect(handle.current?.getDraft()).toEqual({
      text: 'Look at @Ana Lopez @Jon Berg ',
      tokens: [
        { ...ana, start: 8, end: 18 },
        { kind: 'mention', id: 'jon', label: 'Jon Berg', start: 19, end: 28 },
      ],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.10 keeps a selection and inserts after it, and goes on a new line after a code block', async () => {
    const { user, insert, handle } = renderComposer();
    await user.click(box());
    await user.keyboard('Hello{Control>}a{/Control}');
    insert();
    expect(handle.current?.getDraft().text).toBe('Hello @Ana Lopez ');
    await user.keyboard('{Shift>}{Enter}{/Shift}```const a = 1');
    insert();
    expect(handle.current?.getDraft()).toEqual({
      text: 'Hello @Ana Lopez \n```\nconst a = 1\n```\n@Ana Lopez ',
      tokens: [
        { ...ana, start: 6, end: 16 },
        { ...ana, start: 38, end: 48 },
      ],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.10 makes the insertion one undo step of its own', async () => {
    const { user, insert, handle } = renderComposer();
    await user.click(box());
    await user.keyboard('Hello');
    insert();
    expect(handle.current?.getDraft().text).toBe('Hello @Ana Lopez ');
    await user.keyboard('{Control>}z{/Control}');
    expect(handle.current?.getDraft()).toEqual({ text: 'Hello', tokens: [] });
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(handle.current?.getDraft().tokens).toEqual([{ ...ana, start: 6, end: 16 }]);
  });

  it('UIC-MESSAGE-COMPOSER-4.10 reports a removed pill and inserts it again', async () => {
    const { user, insert, onChange } = renderComposer({
      defaultValue: { text: 'See @Ana Lopez', tokens: [{ ...ana, start: 4, end: 14 }] },
    });
    // Focus from the keyboard keeps the caret where the composer put it: after the pill.
    await user.tab();
    await user.keyboard('{Backspace}');
    expect(onChange).toHaveBeenLastCalledWith({ text: 'See ', tokens: [] });
    expect(insert()).toBe('inserted');
    expect(onChange).toHaveBeenLastCalledWith({
      text: 'See @Ana Lopez ',
      tokens: [{ ...ana, start: 4, end: 14 }],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.10 refuses while disabled or editing, and reads the draft under an edit and what the text box shows', () => {
    const draft = { text: 'Draft', tokens: [] };
    const { insert, handle, rerender, onChange } = renderComposer({
      defaultValue: draft,
      isDisabled: true,
    });
    expect(insert()).toBe('disabled');
    rerender(
      <RichMessageComposer
        handleRef={handle}
        defaultValue={draft}
        onChange={onChange}
        editValue={{ text: 'Sent earlier', tokens: [] }}
      />,
    );
    expect(insert()).toBe('editing');
    expect(handle.current?.getDraft()).toEqual(draft);
    expect(handle.current?.getValue()).toEqual({ text: 'Sent earlier', tokens: [] });
    expect(onChange).not.toHaveBeenCalled();
    rerender(<RichMessageComposer handleRef={handle} defaultValue={draft} onChange={onChange} />);
    expect(handle.current?.getValue()).toEqual(draft);
  });

  it('UIC-MESSAGE-COMPOSER-4.10 refuses while a sent message waits, inserts while a reply runs, and reads a stored draft', async () => {
    const storage = createMemoryStorage();
    storage.setItem(
      'draft',
      JSON.stringify({ text: '@Ana Lopez ', tokens: [{ ...ana, start: 0, end: 10 }] }),
    );
    const submission = deferred();
    const user = userEvent.setup();
    const handle = createRef<MessageComposerHandle>();
    const onSubmit = () => submission.promise;
    const { rerender } = render(
      <UiProvider storage={storage}>
        <RichMessageComposer handleRef={handle} persistKey="draft" onSubmit={onSubmit} />
      </UiProvider>,
    );
    expect(handle.current?.getDraft().tokens).toEqual([{ ...ana, start: 0, end: 10 }]);
    await user.click(box());
    await user.keyboard('{Enter}');
    let result: string | undefined;
    act(() => {
      result = handle.current?.insertToken(ana);
    });
    expect(result).toBe('submitting');
    await act(async () => submission.resolve());
    expect(handle.current?.getDraft()).toEqual({ text: '', tokens: [] });
    rerender(
      <UiProvider storage={storage}>
        <RichMessageComposer handleRef={handle} persistKey="draft" isPending onStop={vi.fn()} />
      </UiProvider>,
    );
    act(() => {
      result = handle.current?.insertToken(ana);
    });
    expect(result).toBe('inserted');
  });

  it('UIC-MESSAGE-COMPOSER-4.10 inserts several pills in order at the caret as one undo step, a bare one without its trigger', async () => {
    const { user, handle, onChange } = renderComposer();
    await user.click(box());
    await user.keyboard('Hi there');
    await placeCaret(user, 'Hi'.length);
    await user.tab();
    let result: string | undefined;
    act(() => {
      result = handle.current?.insertTokens([
        { kind: 'mention', id: 'ada', label: 'Ada Lee' },
        { kind: 'mention', id: 'zoe', label: 'Zoë Ångström' },
        { kind: 'mention', id: 'sheet-c4-pin2', label: 'sheet:C4:pin2', bare: true },
      ]);
    });
    expect(result).toBe('inserted');
    expect(box()).toHaveFocus();
    const draft = {
      text: 'Hi @Ada Lee @Zoë Ångström sheet:C4:pin2 there',
      tokens: [
        { kind: 'mention', id: 'ada', label: 'Ada Lee', start: 3, end: 11 },
        { kind: 'mention', id: 'zoe', label: 'Zoë Ångström', start: 12, end: 25 },
        {
          kind: 'mention',
          id: 'sheet-c4-pin2',
          label: 'sheet:C4:pin2',
          bare: true,
          start: 26,
          end: 39,
        },
      ],
    };
    expect(onChange).toHaveBeenLastCalledWith(draft);
    await user.keyboard('{Control>}z{/Control}');
    expect(handle.current?.getDraft()).toEqual({ text: 'Hi there', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.3 and 4.10 removes each inserted pill whole with Backspace and sends the rest with its ranges', async () => {
    const { user, handle, onSubmit } = renderComposer();
    act(() => {
      handle.current?.insertTokens([
        { kind: 'mention', id: 'ada', label: 'Ada Lee' },
        { kind: 'mention', id: 'sam', label: 'Sam Rivera' },
      ]);
    });
    expect(box()).toHaveFocus();
    /** Backspace with the caret right after the pill that ends at `end`. */
    const backspaceAfter = async (end: number) => {
      await user.tab();
      act(() => {
        handle.current?.setSelection({ start: end, end });
      });
      // Focus from the keyboard keeps the caret where the composer put it.
      await user.tab({ shift: true });
      await user.keyboard('{Backspace}');
    };
    await backspaceAfter('@Ada Lee @Sam Rivera'.length);
    expect(handle.current?.getDraft()).toEqual({
      text: '@Ada Lee  ',
      tokens: [{ kind: 'mention', id: 'ada', label: 'Ada Lee', start: 0, end: 8 }],
    });
    expect(screen.getByRole('status')).toHaveTextContent('Sam Rivera removed');
    await backspaceAfter('@Ada Lee'.length);
    expect(handle.current?.getDraft()).toEqual({ text: '  ', tokens: [] });
    act(() => {
      handle.current?.insertTokens([{ kind: 'mention', id: 'sam', label: 'Sam Rivera' }]);
    });
    // It goes in at the caret, where the last removed pill was, and reuses the space after it.
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({
      text: '@Sam Rivera  ',
      tokens: [{ kind: 'mention', id: 'sam', label: 'Sam Rivera', start: 0, end: 11 }],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.10 inserts none of several tokens while disabled, and nothing for an empty list', () => {
    const draft = { text: 'Draft', tokens: [] };
    const { handle, onChange, rerender } = renderComposer({
      defaultValue: draft,
      isDisabled: true,
    });
    let result: string | undefined;
    act(() => {
      result = handle.current?.insertTokens([ana, ana]);
    });
    expect(result).toBe('disabled');
    rerender(<RichMessageComposer handleRef={handle} defaultValue={draft} onChange={onChange} />);
    act(() => {
      result = handle.current?.insertTokens([]);
    });
    expect(result).toBe('inserted');
    expect(handle.current?.getDraft()).toEqual(draft);
    expect(onChange).not.toHaveBeenCalled();
  });
});
