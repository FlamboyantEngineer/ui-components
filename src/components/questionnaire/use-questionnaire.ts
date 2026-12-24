'use client';

import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { readOwn } from '../../utils/read-own.js';
import { useLatest } from '../../utils/use-latest.js';
import { useNativeReset } from '../../utils/use-native-reset.js';
import {
  type QuestionnaireAnswers,
  questionnaireHooks as hooks,
  type QuestionnaireState,
} from './questionnaire-hooks.js';

interface QuestionnaireOptions {
  items: readonly string[] | undefined;
  currentKey: string | undefined;
  defaultCurrentKey: string | undefined;
  onCurrentKeyChange: ((key: string) => void) | undefined;
  onSubmit: ((answers: QuestionnaireAnswers) => void) | undefined;
  /** The answers kept outside the form (controlled), read instead of its controls. */
  answers: QuestionnaireAnswers | undefined;
  isReadOnly: boolean;
}

/** What the form's questions hold now: which are answered and which are enabled and required. */
interface Snapshot {
  answered: ReadonlySet<string>;
  required: ReadonlySet<string>;
}

function readItems(form: HTMLFormElement | null) {
  return Array.from(
    form?.querySelectorAll<HTMLFieldSetElement>(`.${hooks.slotClass('item')}`) ?? [],
  );
}

/**
 * The non-empty values each question submits, by name: from `given` when the caller keeps them. A
 * name such as `__proto__` is a key of its own.
 */
/** The non-empty texts of one answer. */
function filledValues(values: readonly unknown[]): string[] {
  return values
    .filter((value): value is string => typeof value === 'string')
    .filter((value) => value.trim() !== '');
}

function readAnswers(
  form: HTMLFormElement | null,
  given: QuestionnaireAnswers | undefined,
): QuestionnaireAnswers {
  const data = form && !given ? new FormData(form) : null;
  return Object.fromEntries(
    readItems(form).map((item) => {
      const values: unknown[] = given
        ? (readOwn(given, item.name) ?? [])
        : (data?.getAll(item.name) ?? []);
      return [item.name, filledValues(values)];
    }),
  );
}

function readSnapshot(
  form: HTMLFormElement | null,
  given: QuestionnaireAnswers | undefined,
): Snapshot {
  const answers = readAnswers(form, given);
  return {
    answered: new Set(
      Object.keys(answers).filter((name) => (readOwn(answers, name) ?? []).length > 0),
    ),
    required: new Set(
      readItems(form)
        .filter((item) => item.hasAttribute('data-required') && !item.matches(':disabled'))
        .map((item) => item.name),
    ),
  };
}

function isSameSet(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  return a.size === b.size && [...a].every((name) => b.has(name));
}

/**
 * Moves focus to a question's answer: its chosen radio, else its first control, else itself. Focus
 * already in the question stays where it is, such as in the field the reader pressed Enter in.
 */
function focusItem(form: HTMLFormElement | null, name: string | null) {
  const item = readItems(form).find((candidate) => candidate.name === name);
  if (containsFocus(item)) return;
  const control =
    item?.querySelector<HTMLInputElement>('input[type="radio"]:checked:not(:disabled)') ??
    item?.querySelector<HTMLElement>(
      ':is(input:not([type="hidden"]), select, textarea, button):not(:disabled)',
    );
  (control ?? item)?.focus();
}

/** Only fieldsets whose disabled state applies to the form, outside their first legend. */
function findAncestorFieldsets(form: HTMLFormElement): HTMLFieldSetElement[] {
  const fieldsets: HTMLFieldSetElement[] = [];
  for (
    let fieldset = form.parentElement?.closest('fieldset');
    fieldset;
    fieldset = fieldset.parentElement?.closest('fieldset')
  ) {
    if (!fieldset.querySelector(':scope > legend')?.contains(form)) fieldsets.push(fieldset);
  }
  return fieldsets;
}

/** A parent can disable the form's controls without committing a render of the questionnaire. */
function observeAncestorDisabled(form: HTMLFormElement, onChange: () => void) {
  const view = form.ownerDocument.defaultView;
  const fieldsets = findAncestorFieldsets(form);
  if (!view || fieldsets.length === 0) return undefined;
  const readDisabled = () => fieldsets.some((fieldset) => fieldset.disabled);
  let isDisabled = readDisabled();
  const observer = new view.MutationObserver(() => {
    const next = readDisabled();
    if (next === isDisabled) return;
    isDisabled = next;
    onChange();
  });
  for (const fieldset of fieldsets) observer.observe(fieldset, { attributeFilter: ['disabled'] });
  return () => observer.disconnect();
}

/** Re-reads the questions after every render and on every change, keeping the last equal read. */
function useSnapshot(given: QuestionnaireAnswers | undefined) {
  const formRef = useRef<HTMLFormElement>(null);
  // `null` until the committed form is first read, which never happens on the server.
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  // Bumped on each change to the answers: the next commit re-reads them.
  const [, setChanges] = useState(0);
  const noteChange = () => setChanges((count) => count + 1);
  const refresh = () => {
    const next = readSnapshot(formRef.current, given);
    setSnapshot((shown) =>
      shown && isSameSet(shown.answered, next.answered) && isSameSet(shown.required, next.required)
        ? shown
        : next,
    );
    return next;
  };
  const refreshRef = useLatest(refresh);
  // A native reset empties the controls without a change event.
  useNativeReset(formRef, refresh);
  useLayoutEffect(() => {
    const form = formRef.current;
    return form ? observeAncestorDisabled(form, () => refreshRef.current()) : undefined;
  }, [refreshRef]);
  // The answers live in the form's controls, which only the committed DOM shows; an equal read
  // keeps the shown state, so this settles after one pass.
  useLayoutEffect(() => void refresh());
  return { formRef, snapshot, refresh, noteChange };
}

const unansweredRequired = (read: Snapshot, names: readonly string[]) =>
  names.filter((name) => read.required.has(name) && !read.answered.has(name));

/**
 * The questionnaire's state: the shown question while stepping through `items`, which questions
 * are answered, required, skipped or invalid, and the steps that move between them. Next and Submit
 * stop at a required question without an answer and mark it invalid.
 */
export function useQuestionnaire(options: QuestionnaireOptions) {
  const items = options.items ?? null;
  const { formRef, snapshot, refresh, noteChange } = useSnapshot(options.answers);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set());
  const [current, setCurrent] = useControllableState<string | undefined>(
    options.currentKey,
    options.defaultCurrentKey,
    (key) => key !== undefined && options.onCurrentKeyChange?.(key),
  );
  const found = items && current !== undefined ? items.indexOf(current) : -1;
  const position = Math.max(found, 0);
  const currentKey = items?.[position] ?? null;
  const count = items?.length ?? 0;
  // The question a step asked for, kept until the shown question changes: focus follows only when
  // the question shown next is the one asked for, however many renders the host makes in between,
  // so a step the host answers with another question does not move focus.
  const requested = useRef<string | null>(null);
  useLayoutEffect(() => {
    const asked = requested.current;
    requested.current = null;
    if (asked !== null && asked === currentKey) focusItem(formRef.current, currentKey);
  }, [currentKey, formRef]);
  const goTo = (index: number) => {
    const key = items?.[index];
    if (key === undefined) return;
    requested.current = key;
    setCurrent(key);
  };
  const mark = (names: readonly string[]) => setMarked((shown) => new Set([...shown, ...names]));
  const goNext = () => {
    if (currentKey === null) return;
    const unanswered = unansweredRequired(refresh(), [currentKey]);
    if (unanswered.length > 0) {
      mark(unanswered);
      focusItem(formRef.current, currentKey);
    } else goTo(position + 1);
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    // React also bubbles the submit of a form in a portal through this form.
    if (event.target !== event.currentTarget) return undefined;
    event.preventDefault();
    if (items && position < count - 1) return goNext();
    // A read-only questionnaire shows its answers; it never sends them.
    if (options.isReadOnly) return undefined;
    const read = refresh();
    const unanswered = unansweredRequired(read, [...read.required]);
    const first = readItems(formRef.current).find((item) => unanswered.includes(item.name));
    if (!first) return options.onSubmit?.(readAnswers(formRef.current, options.answers));
    mark(unanswered);
    if (items?.includes(first.name)) goTo(items.indexOf(first.name));
    focusItem(formRef.current, first.name);
  };
  // Until the form is read, what the props already say: the answers the caller keeps, and the
  // questions each item declares required as it renders, which come before the actions.
  const [declared] = useState(() => new Map<string, boolean>());
  const isAnswered = (name: string) =>
    snapshot
      ? snapshot.answered.has(name)
      : filledValues(readOwn(options.answers ?? {}, name) ?? []).length > 0;
  const isRequired = (name: string) =>
    snapshot ? snapshot.required.has(name) : declared.get(name) === true;
  const state: QuestionnaireState = {
    isStepping: items !== null,
    isReadOnly: options.isReadOnly,
    currentKey,
    position,
    count,
    statusOf: (name: string) =>
      isAnswered(name) ? 'answered' : skipped.has(name) ? 'skipped' : 'unanswered',
    isInvalid: (name: string) => isRequired(name) && marked.has(name) && !isAnswered(name),
    isRequired,
    declareRequired: (name: string, required: boolean) => void declared.set(name, required),
    noteChange,
    goPrevious: () => goTo(position - 1),
    goNext,
    skip: () => {
      if (currentKey !== null) setSkipped((shown) => new Set(shown).add(currentKey));
      goTo(position + 1);
    },
    advance: () => (items && position < count - 1 ? goNext() : formRef.current?.requestSubmit()),
  };
  return { formRef, state, onSubmit };
}
