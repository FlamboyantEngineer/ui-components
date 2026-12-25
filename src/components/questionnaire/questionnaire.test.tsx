import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import {
  Questionnaire,
  QuestionnaireActions,
  type QuestionnaireAnswers,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from './index.js';

const items = ['crossing', 'extras', 'note'];

/** A question's fieldset, which comes before the checkbox group it names. */
function question(name: string): HTMLElement {
  const [fieldset] = screen.getAllByRole('group', { name });
  if (!fieldset) throw new Error(`No question named ${name}`);
  return fieldset;
}

function Trip({
  stepped = true,
  onSubmit,
  currentKey,
  onCurrentKeyChange,
  answers,
  isCrossingDisabled = false,
}: {
  stepped?: boolean;
  onSubmit?: (answers: Record<string, string[]>) => void;
  currentKey?: string;
  onCurrentKeyChange?: (key: string) => void;
  answers?: QuestionnaireAnswers;
  isCrossingDisabled?: boolean;
}): ReactNode {
  return (
    <Questionnaire
      aria-label="Trip"
      items={stepped ? items : undefined}
      currentKey={currentKey}
      onCurrentKeyChange={onCurrentKeyChange}
      onSubmit={onSubmit}
      answers={answers}
    >
      <QuestionnaireProgress />
      <QuestionnaireItem name="crossing" isRequired isDisabled={isCrossingDisabled}>
        <QuestionnaireTitle>Which crossing?</QuestionnaireTitle>
        <QuestionnaireDescription>Both reach the island.</QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="ferry" description="Hourly from the quay">
            Ferry
          </QuestionnaireChoice>
          <QuestionnaireChoice value="bridge">Bridge</QuestionnaireChoice>
        </QuestionnaireChoices>
        <QuestionnaireError />
      </QuestionnaireItem>
      <QuestionnaireItem name="extras">
        <QuestionnaireTitle>Anything else?</QuestionnaireTitle>
        <QuestionnaireChoices selectionMode="multiple">
          <QuestionnaireChoice value="bike">Bike</QuestionnaireChoice>
          <QuestionnaireChoice value="lunch">Lunch</QuestionnaireChoice>
          <QuestionnaireChoice value="cabin" isDisabled>
            Cabin
          </QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireItem name="note" isRequired>
        <QuestionnaireTitle>A note for the crew</QuestionnaireTitle>
        <QuestionnaireInput placeholder="Your note" />
        <QuestionnaireError>Write a note first.</QuestionnaireError>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireSkip />
        <QuestionnaireNext />
        <QuestionnaireSubmit />
      </QuestionnaireActions>
    </Questionnaire>
  );
}

it('UIC-QUESTIONNAIRE-1.1 shows every question as a named, described group without items', () => {
  const { container } = render(<Trip stepped={false} />);
  const form = screen.getByRole('form', { name: 'Trip' });
  expect(form).toHaveAttribute('novalidate');
  expect(form).not.toHaveAttribute('data-stepping');
  const crossing = screen.getByRole('group', { name: 'Which crossing?' });
  expect(crossing).toHaveAccessibleDescription('Both reach the island.');
  expect(crossing).toHaveAttribute('data-required', 'true');
  expect(crossing).toHaveAttribute('data-status', 'unanswered');
  expect(question('Anything else?')).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'A note for the crew' })).toBeVisible();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit' })).toHaveAttribute('type', 'submit');
  expectHooksMatchSpec(container, 'QUESTIONNAIRE', {
    slots: ['item', 'title', 'description', 'choices', 'choice', 'input', 'actions', 'submit'],
  });
});

it('UIC-QUESTIONNAIRE-1.1 keeps the visible answer status in step with a native reset', async () => {
  const user = userEvent.setup();
  render(
    <Questionnaire aria-label="Notes">
      <QuestionnaireItem name="note" isRequired>
        <QuestionnaireTitle>Note</QuestionnaireTitle>
        <QuestionnaireInput />
        <QuestionnaireError>Write a note.</QuestionnaireError>
      </QuestionnaireItem>
      <button type="reset">Reset notes</button>
      <QuestionnaireSubmit />
    </Questionnaire>,
  );
  const input = screen.getByRole('textbox', { name: 'Note' });
  const item = question('Note');
  await user.type(input, 'Window seat');
  expect(item).toHaveAttribute('data-status', 'answered');
  const form = screen.getByRole('form', { name: 'Notes' });
  form.addEventListener('reset', (event) => event.preventDefault(), { once: true });
  await user.click(screen.getByRole('button', { name: 'Reset notes' }));
  expect(input).toHaveValue('Window seat');
  expect(item).toHaveAttribute('data-status', 'answered');
  await user.click(screen.getByRole('button', { name: 'Reset notes' }));
  expect(input).toHaveValue('');
  await waitFor(() => expect(item).toHaveAttribute('data-status', 'unanswered'));
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(item).toHaveAttribute('data-invalid', 'true');
});

it('UIC-QUESTIONNAIRE-2.3 leaves a portaled form to handle its own submission', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const onOtherSubmit = vi.fn();
  render(
    <Questionnaire aria-label="Survey" onSubmit={onSubmit}>
      <QuestionnaireItem name="note" isRequired>
        <QuestionnaireTitle>Note</QuestionnaireTitle>
        <QuestionnaireInput />
        <QuestionnaireError />
      </QuestionnaireItem>
      {createPortal(
        <form
          aria-label="Separate form"
          onSubmit={(event) => {
            onOtherSubmit();
            event.preventDefault();
          }}
        >
          <button type="submit">Save independently</button>
        </form>,
        document.body,
      )}
    </Questionnaire>,
  );
  await user.click(screen.getByRole('button', { name: 'Save independently' }));
  expect(onOtherSubmit).toHaveBeenCalledOnce();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox', { name: 'Note' })).not.toHaveAttribute('aria-invalid');
  expect(screen.getByRole('button', { name: 'Save independently' })).toHaveFocus();
});

it('UIC-QUESTIONNAIRE-1.2 steps through the items one at a time with its progress', async () => {
  const user = userEvent.setup();
  const { container } = render(<Trip />);
  expect(screen.getByRole('form', { name: 'Trip' })).toHaveAttribute('data-stepping', 'true');
  const progress = screen.getByRole('progressbar', { name: 'Questions' });
  expect(progress).toHaveTextContent('Question 1 of 3');
  expect(progress).toHaveAttribute('aria-valuenow', '1');
  expect(progress).toHaveAttribute('aria-valuemax', '3');
  const crossing = screen.getByRole('group', { name: 'Which crossing?' });
  expect(crossing).toHaveAttribute('data-current', 'true');
  expect(screen.queryAllByRole('group', { name: 'Anything else?' })).toEqual([]);
  expect(screen.queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('radio', { name: 'Ferry' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  const extras = question('Anything else?');
  expect(crossing).not.toBeVisible();
  expect(progress).toHaveTextContent('Question 2 of 3');
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bike' })).toHaveFocus());
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Ferry' })).toHaveFocus());
  expect(extras).not.toBeVisible();
  expectHooksMatchSpec(container, 'QUESTIONNAIRE', {
    slots: ['progress', 'item', 'title', 'choices', 'choice', 'actions', 'next'],
  });
});

it('UIC-QUESTIONNAIRE-1.2 follows a controlled current question', async () => {
  const user = userEvent.setup();
  const onCurrentKeyChange = vi.fn();
  render(<Trip currentKey="extras" onCurrentKeyChange={onCurrentKeyChange} />);
  expect(question('Anything else?')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(onCurrentKeyChange).toHaveBeenCalledWith('crossing');
  expect(question('Anything else?')).toBeVisible();
});

/** A host that refuses every step and changes the current question with its own button. */
function RefusingHost() {
  const [currentKey, setCurrentKey] = useState('extras');
  return (
    <>
      <button type="button" onClick={() => setCurrentKey('note')}>
        Show the note
      </button>
      {/* The host refuses every step the questionnaire asks for. */}
      <Trip currentKey={currentKey} onCurrentKeyChange={() => undefined} />
    </>
  );
}

it('UIC-QUESTIONNAIRE-1.2 moves no focus when the host applies a key of its own after refusing a step', async () => {
  const user = userEvent.setup();
  render(<RefusingHost />);
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(question('Anything else?')).toBeVisible();
  const outside = screen.getByRole('button', { name: 'Show the note' });
  await user.click(outside);
  expect(screen.getByRole('textbox', { name: 'A note for the crew' })).toBeVisible();
  expect(outside).toHaveFocus();
});

/** A host that shows a saving note when asked for a step, and the step a moment later. */
function SavingHost() {
  const [currentKey, setCurrentKey] = useState('extras');
  const [pending, setPending] = useState<string | null>(null);
  return (
    <>
      {pending !== null && <p>Saving…</p>}
      <Trip
        currentKey={currentKey}
        onCurrentKeyChange={(key) => {
          setPending(key);
          setTimeout(() => {
            setPending(null);
            setCurrentKey(key);
          }, 100);
        }}
      />
    </>
  );
}

it('UIC-QUESTIONNAIRE-1.2 focuses the asked-for question when the host renders before showing it', async () => {
  const user = userEvent.setup();
  render(<SavingHost />);
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByText('Saving…')).toBeInTheDocument();
  await waitFor(() => expect(question('Which crossing?')).toBeVisible());
  expect(screen.getByRole('radio', { name: 'Ferry' })).toHaveFocus();
});

const choice = (name: string) => screen.getByText(name).closest('.ui-questionnaire__choice');

it('UIC-QUESTIONNAIRE-1.3 answers with one radio, any checkboxes or the reader’s words', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Trip stepped={false} onSubmit={onSubmit} />);
  const ferry = screen.getByRole('radio', { name: 'Ferry' });
  expect(ferry).toHaveAccessibleDescription('Hourly from the quay');
  expect(screen.getByRole('radiogroup', { name: 'Which crossing?' })).toBeInTheDocument();
  await user.click(ferry);
  await user.click(screen.getByRole('radio', { name: 'Bridge' }));
  expect(ferry).not.toBeChecked();
  expect(choice('Bridge')).toHaveAttribute('data-selected', 'true');
  expect(choice('Ferry')).not.toHaveAttribute('data-selected');
  const extras = question('Anything else?');
  await user.click(within(extras).getByRole('checkbox', { name: 'Bike' }));
  await user.click(within(extras).getByRole('checkbox', { name: 'Lunch' }));
  expect(within(extras).getByRole('checkbox', { name: 'Cabin' })).toBeDisabled();
  expect(extras).toHaveAttribute('data-status', 'answered');
  await user.type(screen.getByRole('textbox', { name: 'A note for the crew' }), 'Window seat');
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledWith({
    crossing: ['bridge'],
    extras: ['bike', 'lunch'],
    note: ['Window seat'],
  });
});

it('UIC-QUESTIONNAIRE-1.3 reports controlled choices and text', async () => {
  const user = userEvent.setup();
  const onChoices = vi.fn();
  const onText = vi.fn();
  render(
    <Questionnaire aria-label="Controlled">
      <QuestionnaireItem name="crossing">
        <QuestionnaireTitle>Which crossing?</QuestionnaireTitle>
        <QuestionnaireChoices value={['ferry']} onChange={onChoices}>
          <QuestionnaireChoice value="ferry">Ferry</QuestionnaireChoice>
          <QuestionnaireChoice value="bridge">Bridge</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireItem name="note" isDisabled>
        <QuestionnaireTitle>Note</QuestionnaireTitle>
        <QuestionnaireInput aria-label="Crew note" type="email" value="ada@example.com" />
      </QuestionnaireItem>
      <QuestionnaireItem name="seat">
        <QuestionnaireTitle>Seat</QuestionnaireTitle>
        <QuestionnaireInput defaultValue="12" onChange={onText} />
      </QuestionnaireItem>
    </Questionnaire>,
  );
  expect(screen.getByRole('radio', { name: 'Ferry' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Bridge' }));
  expect(onChoices).toHaveBeenCalledWith(['bridge']);
  expect(screen.getByRole('radio', { name: 'Ferry' })).toBeChecked();
  const note = screen.getByRole('textbox', { name: 'Crew note' });
  expect(note).toHaveAttribute('type', 'email');
  expect(note).toBeDisabled();
  expect(screen.getByRole('group', { name: 'Note' })).toHaveAttribute('data-disabled', 'true');
  await user.type(screen.getByRole('textbox', { name: 'Seat' }), 'A');
  expect(onText).toHaveBeenLastCalledWith('12A');
  expect(screen.getByRole('group', { name: 'Seat' })).toHaveAttribute('data-status', 'answered');
});

it('UIC-QUESTIONNAIRE-2.1 skips an optional question and keeps a required one', async () => {
  const user = userEvent.setup();
  render(<Trip />);
  expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('radio', { name: 'Ferry' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  const extras = question('Anything else?');
  await user.click(screen.getByRole('button', { name: 'Skip' }));
  expect(extras).toHaveAttribute('data-status', 'skipped');
  expect(screen.getByRole('group', { name: 'A note for the crew' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit' })).toBeVisible();
});

it('UIC-QUESTIONNAIRE-2.2 stops Next at a required question until it has an answer', async () => {
  const user = userEvent.setup();
  const { container } = render(<Trip />);
  const crossing = screen.getByRole('group', { name: 'Which crossing?' });
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(crossing).toBeVisible();
  expect(crossing).toHaveAttribute('data-invalid', 'true');
  expect(crossing).toHaveAccessibleDescription(
    'Both reach the island. Answer this question to continue.',
  );
  expect(screen.getByRole('radio', { name: 'Ferry' })).toHaveFocus();
  expectHooksMatchSpec(container, 'QUESTIONNAIRE', { slots: ['error'] });
  await user.click(screen.getByRole('radio', { name: 'Bridge' }));
  expect(crossing).not.toHaveAttribute('data-invalid');
  expect(container.querySelector('.ui-questionnaire__error')).toBeNull();
  expect(crossing).toHaveAccessibleDescription('Both reach the island.');
});

it('UIC-QUESTIONNAIRE-2.2 can advance through a disabled required question', async () => {
  const user = userEvent.setup();
  render(<Trip isCrossingDisabled />);
  const crossing = question('Which crossing?');
  expect(crossing).toHaveAttribute('data-required', 'true');
  expect(within(crossing).getByRole('radio', { name: 'Ferry' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Skip' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(crossing).not.toHaveAttribute('data-invalid');
  expect(screen.getByRole('progressbar')).toHaveTextContent('Question 2 of 3');
  expect(screen.getByRole('checkbox', { name: 'Bike' })).toHaveFocus();
});

it('UIC-QUESTIONNAIRE-2.2 UIC-QUESTIONNAIRE-2.3 clears a disabled question error and restores its requirement when enabled', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const view = render(<Trip stepped={false} onSubmit={onSubmit} />);
  const crossing = question('Which crossing?');
  const ferry = within(crossing).getByRole('radio', { name: 'Ferry' });
  const submit = screen.getByRole('button', { name: 'Submit' });
  await user.type(screen.getByRole('textbox', { name: 'A note for the crew' }), 'Window seat');
  await user.click(submit);
  expect(crossing).toHaveAttribute('data-invalid', 'true');
  expect(onSubmit).not.toHaveBeenCalled();

  view.rerender(<Trip stepped={false} onSubmit={onSubmit} isCrossingDisabled />);
  expect(crossing).not.toHaveAttribute('data-invalid');
  expect(crossing).not.toHaveAccessibleDescription(/Answer this question/);
  expect(ferry).toBeDisabled();
  await user.click(submit);
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
    crossing: [],
    extras: [],
    note: ['Window seat'],
  });

  view.rerender(<Trip stepped={false} onSubmit={onSubmit} />);
  expect(ferry).toBeEnabled();
  await user.click(submit);
  expect(crossing).toHaveAttribute('data-invalid', 'true');
  expect(ferry).toHaveFocus();
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it('UIC-QUESTIONNAIRE-1.4 UIC-QUESTIONNAIRE-2.3 preserves an owner-provided answer for a disabled question', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const answers = { crossing: ['ferry'], extras: [], note: ['Window seat'] };
  render(<Trip stepped={false} onSubmit={onSubmit} answers={answers} isCrossingDisabled />);
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(answers);
});

function LockingFieldsets({ children }: { children: ReactNode }) {
  const [isOuterDisabled, setOuterDisabled] = useState(false);
  const [isInnerDisabled, setInnerDisabled] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOuterDisabled((disabled) => !disabled)}>
        Toggle outer fieldset
      </button>
      <button type="button" onClick={() => setInnerDisabled((disabled) => !disabled)}>
        Toggle inner fieldset
      </button>
      <fieldset disabled={isOuterDisabled}>
        <fieldset disabled={isInnerDisabled}>{children}</fieldset>
      </fieldset>
    </>
  );
}

it('UIC-QUESTIONNAIRE-2.2 refreshes validation when enclosing fieldsets disable the same questionnaire child', async () => {
  const user = userEvent.setup();
  render(
    <LockingFieldsets>
      <Trip stepped={false} />
    </LockingFieldsets>,
  );
  const crossing = question('Which crossing?');
  const ferry = within(crossing).getByRole('radio', { name: 'Ferry' });
  const outer = screen.getByRole('button', { name: 'Toggle outer fieldset' });
  const inner = screen.getByRole('button', { name: 'Toggle inner fieldset' });
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(crossing).toHaveAttribute('data-invalid', 'true');

  await user.click(outer);
  expect(ferry).toBeDisabled();
  await waitFor(() => expect(crossing).not.toHaveAttribute('data-invalid'));
  await user.click(inner);
  await user.click(outer);
  expect(ferry).toBeDisabled();
  expect(crossing).not.toHaveAttribute('data-invalid');

  await user.click(inner);
  expect(ferry).toBeEnabled();
  await waitFor(() => expect(crossing).toHaveAttribute('data-invalid', 'true'));
});

it('UIC-QUESTIONNAIRE-2.3 submits from the last question, or returns to the first unanswered', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Trip onSubmit={onSubmit} />);
  await user.click(screen.getByRole('radio', { name: 'Ferry' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  const note = screen.getByRole('textbox', { name: 'A note for the crew' });
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'A note for the crew' })).toHaveAccessibleDescription(
    'Write a note first.',
  );
  await user.type(note, 'Window seat{Enter}');
  expect(onSubmit).toHaveBeenCalledWith({ crossing: ['ferry'], extras: [], note: ['Window seat'] });
});

it('UIC-QUESTIONNAIRE-1.2 focuses a composed answer control when stepping to its question', async () => {
  const user = userEvent.setup();
  render(
    <Questionnaire items={['note', 'seat']}>
      <QuestionnaireItem name="note">
        <QuestionnaireTitle>Note</QuestionnaireTitle>
        <textarea aria-label="Note" name="note" />
      </QuestionnaireItem>
      <QuestionnaireItem name="seat">
        <QuestionnaireTitle>Seat</QuestionnaireTitle>
        <select aria-label="Seat" name="seat">
          <option>Window</option>
        </select>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireNext />
      </QuestionnaireActions>
    </Questionnaire>,
  );
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('combobox', { name: 'Seat' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByRole('textbox', { name: 'Note' })).toHaveFocus();
});

it('UIC-QUESTIONNAIRE-2.3 moves on with Enter in an input before the last question', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(
    <Questionnaire aria-label="Two" items={['name', 'seat']} onSubmit={onSubmit}>
      <QuestionnaireItem name="name" isRequired>
        <QuestionnaireTitle>Name</QuestionnaireTitle>
        <QuestionnaireInput />
      </QuestionnaireItem>
      <QuestionnaireItem name="seat">
        <QuestionnaireTitle>Seat</QuestionnaireTitle>
        <QuestionnaireInput />
      </QuestionnaireItem>
    </Questionnaire>,
  );
  const name = screen.getByRole('textbox', { name: 'Name' });
  await user.type(name, '{Enter}');
  expect(name).toBeVisible();
  expect(name).toHaveAttribute('aria-invalid', 'true');
  await user.type(name, 'Ada{Enter}');
  const seat = screen.getByRole('textbox', { name: 'Seat' });
  await waitFor(() => expect(seat).toHaveFocus());
  await user.type(seat, '{Enter}');
  expect(onSubmit).toHaveBeenCalledWith({ name: ['Ada'], seat: [] });
});

/** A one-question form whose answer the caller keeps, with Next kept unavailable until it has one. */
function KeptAnswer({
  answers,
  isReadOnly,
  onSubmit,
}: {
  answers: Record<string, string[]>;
  isReadOnly?: boolean;
  onSubmit?: (answers: Record<string, string[]>) => void;
}): ReactNode {
  const hasAnswer = (answers['note'] ?? []).length > 0;
  return (
    <Questionnaire aria-label="Note" answers={answers} isReadOnly={isReadOnly} onSubmit={onSubmit}>
      <QuestionnaireItem name="note" isRequired>
        <QuestionnaireTitle>A note for the crew</QuestionnaireTitle>
        <QuestionnaireInput defaultValue="Typed but not kept" />
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit
          isDisabled={!hasAnswer}
          focusableWhenDisabled
          tooltip={hasAnswer ? undefined : 'Write a note first'}
        />
      </QuestionnaireActions>
    </Questionnaire>
  );
}

it('UIC-QUESTIONNAIRE-1.4 reads the answers the caller keeps instead of its controls', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const { rerender } = render(<KeptAnswer answers={{ note: [] }} onSubmit={onSubmit} />);
  const item = question('A note for the crew');
  await waitFor(() => expect(item).toHaveAttribute('data-status', 'unanswered'));
  rerender(<KeptAnswer answers={{ note: ['Kept note'] }} onSubmit={onSubmit} />);
  await waitFor(() => expect(item).toHaveAttribute('data-status', 'answered'));
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledWith({ note: ['Kept note'] });
});

it('UIC-QUESTIONNAIRE-1.5 shows the answers read-only and never submits them', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<KeptAnswer answers={{ note: ['Kept note'] }} isReadOnly onSubmit={onSubmit} />);
  const form = screen.getByRole('form', { name: 'Note' });
  expect(form).toHaveAttribute('data-read-only', 'true');
  expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
  const submit = screen.getByRole('button', { name: 'Submit' });
  expect(submit).toHaveAttribute('aria-disabled', 'true');
  expectHooksMatchSpec(form, 'QUESTIONNAIRE');
  await user.click(submit);
  await user.type(screen.getByRole('textbox'), '{Enter}');
  expect(onSubmit).not.toHaveBeenCalled();
});

it('UIC-QUESTIONNAIRE-2.1 keeps an action unavailable with its hint', () => {
  render(<KeptAnswer answers={{ note: [] }} />);
  const form = screen.getByRole('form', { name: 'Note' });
  const submit = screen.getByRole('button', { name: 'Submit' });
  expect(submit).toHaveAttribute('aria-disabled', 'true');
  expect(submit).toHaveClass('ui-questionnaire__submit');
  expectHooksMatchSpec(form, 'QUESTIONNAIRE');
});

it('UIC-QUESTIONNAIRE-2.2 keeps focus in the question when Enter stops at it', async () => {
  const user = userEvent.setup();
  render(<Trip />);
  await user.click(screen.getByRole('radio', { name: /Ferry/ }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  const input = screen.getByRole('textbox', { name: 'A note for the crew' });
  await waitFor(() => expect(input).toHaveFocus());
  await user.keyboard('{Enter}');
  expect(question('A note for the crew')).toHaveAttribute('data-invalid', 'true');
  expect(input).toHaveFocus();
});

it('UIC-QUESTIONNAIRE-1.2 UIC-QUESTIONNAIRE-2.3 shows no progress for an empty step list and still submits', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(
    <Questionnaire aria-label="Empty" items={[]} onSubmit={onSubmit}>
      <QuestionnaireProgress />
      <QuestionnaireActions>
        <QuestionnaireSubmit />
      </QuestionnaireActions>
    </Questionnaire>,
  );
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({});
});

it('UIC-QUESTIONNAIRE-2.2 says which questions need an answer before Next refuses them', () => {
  render(<Trip stepped={false} />);
  expect(screen.getByRole('radiogroup', { name: 'Which crossing?' })).toBeRequired();
  const note = screen.getByRole('textbox', { name: 'A note for the crew' });
  expect(note).toBeRequired();
  // Announced only: the browser does not hold the form.
  expect(note).toBeValid();
  expect(question('Anything else?').querySelector('[aria-required]')).toBeNull();
});
