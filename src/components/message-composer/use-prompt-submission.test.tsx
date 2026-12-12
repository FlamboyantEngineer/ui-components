import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { pressComposingKeys } from '../../../test/composition.js';
import { deferred } from '../../../test/deferred.js';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from '../input-group/input-group.js';
import { type PromptSubmissionOptions, usePromptSubmission } from './message-composer.js';

interface PromptProps extends Omit<PromptSubmissionOptions, 'value' | 'onChange'> {
  initialValue?: string;
}

function Prompt({ initialValue = '', ...props }: PromptProps) {
  const [value, setValue] = useState(initialValue);
  const prompt = usePromptSubmission({ ...props, value, onChange: setValue });
  return (
    <form aria-label="Prompt" aria-busy={prompt.isSubmitting} onSubmit={prompt.onSubmit}>
      <InputGroup>
        <InputGroupTextarea
          aria-label="Message"
          value={value}
          onChange={prompt.onChange}
          onKeyDown={prompt.onKeyDown}
        />
        <InputGroupAddon align="block-end">
          <InputGroupButton type="submit" isDisabled={!prompt.canSubmit}>
            Send
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}

function textarea() {
  return screen.getByRole('textbox', { name: 'Message' });
}

function sendButton() {
  return screen.getByRole('button', { name: 'Send' });
}

it('UIC-INPUT-GROUP-2.1 inserts a Shift+Enter newline, leaves IME keys alone, and submits through the form', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Prompt onSubmit={onSubmit} />);
  await user.type(textarea(), 'First{Shift>}{Enter}{/Shift}Second');
  pressComposingKeys(textarea());
  expect(textarea()).toHaveValue('First\nSecond');
  expect(onSubmit).not.toHaveBeenCalled();

  await user.keyboard('{Enter}');
  expect(onSubmit).toHaveBeenCalledWith('First\nSecond');
  expect(textarea()).toHaveValue('');

  await user.type(textarea(), 'Third');
  await user.click(sendButton());
  expect(onSubmit).toHaveBeenLastCalledWith('Third');
});

it('UIC-INPUT-GROUP-2.1 leaves bare Enter as a newline with a coarse pointer', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Prompt onSubmit={onSubmit} />);
  try {
    await user.type(textarea(), 'First{Enter}Second');
    expect(textarea()).toHaveValue('First\nSecond');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('First\nSecond');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('UIC-INPUT-GROUP-2.2 sends once while a promise is pending and keeps later edits', async () => {
  const user = userEvent.setup();
  let accept!: () => void;
  const submission = new Promise<void>((resolve) => {
    accept = resolve;
  });
  const onSubmit = vi.fn(() => submission);
  render(<Prompt onSubmit={onSubmit} initialValue="First" />);
  await user.click(sendButton());
  await user.type(textarea(), ' and second{Enter}');
  expect(sendButton()).toBeDisabled();
  const form = screen.getByRole('form', { name: 'Prompt', busy: true });
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith('First');
  await act(async () => accept());
  expect(textarea()).toHaveValue('First and second');
  expect(form).toHaveAttribute('aria-busy', 'false');
  expect(sendButton()).toBeEnabled();
});

it('UIC-INPUT-GROUP-2.2 keeps a rejected prompt and allows retry', async () => {
  const user = userEvent.setup();
  const error = new Error('Could not send');
  const onSubmit = vi.fn().mockRejectedValueOnce(error);
  const onSubmitError = vi.fn();
  render(<Prompt onSubmit={onSubmit} onSubmitError={onSubmitError} initialValue="First" />);
  await user.click(sendButton());
  expect(onSubmitError).toHaveBeenCalledWith(error);
  expect(textarea()).toHaveValue('First');
  await user.click(sendButton());
  expect(textarea()).toHaveValue('');
});

it('UIC-INPUT-GROUP-2.2 blocks empty prompts and prompts while a reply is pending', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const { rerender } = render(<Prompt onSubmit={onSubmit} isPending />);
  await user.type(textarea(), ' {Enter}');
  expect(sendButton()).toBeDisabled();
  rerender(<Prompt onSubmit={onSubmit} />);
  expect(sendButton()).toBeDisabled();
  await user.keyboard('Next');
  expect(sendButton()).toBeEnabled();
  rerender(<Prompt onSubmit={onSubmit} isDisabled />);
  await user.keyboard('{Enter}');
  expect(sendButton()).toBeDisabled();
  expect(onSubmit).not.toHaveBeenCalled();
});

function SharedPrompt(props: PromptSubmissionOptions) {
  const prompt = usePromptSubmission(props);
  return (
    <form onSubmit={prompt.onSubmit}>
      <textarea
        aria-label="Message"
        value={props.value}
        onChange={prompt.onChange}
        onKeyDown={prompt.onKeyDown}
      />
      <button type="submit" disabled={!prompt.canSubmit}>
        Send
      </button>
    </form>
  );
}

it.each(['resolve', 'reject'])(
  'UIC-INPUT-GROUP-2.2 isolates equal drafts and their errors across visits on %s',
  async (outcome) => {
    const user = userEvent.setup();
    const a = deferred();
    const b = deferred();
    const first = {
      value: 'Hello',
      draftKey: 'a',
      onChange: vi.fn(),
      onSubmit: () => a.promise,
      onSubmitError: vi.fn(),
    };
    const second = {
      value: 'Hello',
      draftKey: 'b',
      onChange: vi.fn(),
      onSubmit: () => b.promise,
      onSubmitError: vi.fn(),
    };
    const { rerender } = render(<SharedPrompt {...first} />);
    await user.click(sendButton());
    expect(sendButton()).toBeDisabled();
    rerender(<SharedPrompt {...second} />);
    expect(sendButton()).toBeEnabled();
    await user.click(sendButton());
    const failure = new Error('Offline');
    await act(async () => (outcome === 'resolve' ? a.resolve() : a.reject(failure)));
    if (outcome === 'reject') expect(first.onSubmitError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(second.onSubmitError).not.toHaveBeenCalled();
    expect(second.onChange).not.toHaveBeenCalled();
    expect(sendButton()).toBeDisabled();
    rerender(<SharedPrompt {...first} />);
    rerender(<SharedPrompt {...second} />);
    expect(sendButton()).toBeEnabled();
    await act(async () => b.resolve());
    expect(second.onChange).not.toHaveBeenCalled();
    expect(first.onChange).not.toHaveBeenCalled();
  },
);
