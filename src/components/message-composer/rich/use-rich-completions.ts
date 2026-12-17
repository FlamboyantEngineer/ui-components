'use client';

import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorEventListener,
  useEditorState,
} from '@handlewithcare/react-prosemirror';
import type { EditorState } from 'prosemirror-state';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { isThenable } from '../../../utils/is-thenable.js';
import { useLatest } from '../../../utils/use-latest.js';
import { useStateFor } from '../../../utils/use-state-for.js';
import { getCompletionOptionId } from '../../completion-list/completion-list.js';
import { replaceWithPill } from './composer-commands.js';
import type { PlainField } from './composer-field.js';
import { toTextOffset } from './composer-offsets.js';
import {
  findTrigger,
  type MessageComposerTrigger,
  type RichCompletionItem,
  type TriggerRange,
  type Vocabulary,
} from './composer-triggers.js';
import type { MessageComposerCommand, MessageComposerMention } from './rich-message-composer.js';
import { useStableVocabularies } from './rich-vocabularies.js';

export type { RichCompletionItem } from './composer-triggers.js';

interface RichCompletionsOptions {
  mentions: readonly MessageComposerMention[] | undefined;
  commands: readonly MessageComposerCommand[] | undefined;
  triggers: readonly MessageComposerTrigger[] | undefined;
  isEditable: boolean;
  /** Whose draft the editor shows: an answer for another owner's query is dropped. */
  owner: object;
  /** A standalone field resets even a completed search when its source or draft changes. */
  fieldOwner?: object | undefined;
  canTrigger?: PlainField['canTrigger'];
}

/** A vocabulary's answer to one query: its options, or that it is on its way or failed. */
interface Answer {
  query: string;
  /** Where the query's trigger sits and the text typed after it. */
  range: { from: number; text: string };
  /** The key of the vocabulary that answered. */
  vocabulary: string;
  status: 'ready' | 'pending' | 'error';
  items: readonly RichCompletionItem[];
}

/** Identifies a query: its vocabulary, where its trigger sits and the text typed after it. */
function toQueryKey(range: TriggerRange | null): string {
  return range ? `${range.vocabulary.key}|${String(range.from)}|${range.query}` : '';
}

/** Whether the answer is that a query holding a space found nothing, which ends the lookup. */
function isSpacedMiss(answer: Answer): boolean {
  return answer.status === 'ready' && answer.items.length === 0 && /\s/.test(answer.range.text);
}

/**
 * Whether the reader typed on after a query holding a space that found nothing: from the same
 * trigger, a query that starts with it is not asked, so a name nobody has stops the search.
 */
function isExhausted(answer: Answer | null, range: TriggerRange | null): boolean {
  if (!answer || !range || !isSpacedMiss(answer)) return false;
  return (
    answer.vocabulary === range.vocabulary.key &&
    answer.range.from === range.from &&
    range.query.startsWith(answer.range.text)
  );
}

/**
 * Asks the vocabulary for the query's options while the list is wanted (the editor has focus and
 * the list is not dismissed), again whenever the query, its vocabulary or the draft's owner
 * changes. Dismissing the list, blurring the editor or unmounting aborts the request, and its late
 * answer is dropped. A synchronous answer shows at once; a later one shows only while its request is
 * still the current one, and a rejection or a throw shows as a failure, never as an unhandled error.
 */
function useAnswer(
  range: TriggerRange | null,
  { owner, fieldOwner }: RichCompletionsOptions,
  isWanted: boolean,
): Answer | null {
  const key = toQueryKey(range);
  const vocabulary = range?.vocabulary;
  const [answer, setAnswer] = useStateFor<Answer | null>(fieldOwner, null);
  // Declared before the effect, so the effect reads this render's range.
  const latestRange = useLatest(range);
  const exhausted = isExhausted(answer, range);
  useLayoutEffect(() => {
    const current = latestRange.current;
    if (!current || !vocabulary || !isWanted || exhausted) return undefined;
    const controller = new AbortController();
    const settle = (next: Pick<Answer, 'status' | 'items'>) => {
      if (!controller.signal.aborted)
        setAnswer({
          query: key,
          vocabulary: vocabulary.key,
          range: { from: current.from, text: current.query },
          ...next,
        });
    };
    let result: ReturnType<Vocabulary['lookUp']>;
    try {
      result = vocabulary.lookUp(current.query, { signal: controller.signal });
    } catch {
      settle({ status: 'error', items: [] });
      return () => controller.abort();
    }
    if (isThenable(result)) {
      settle({ status: 'pending', items: [] });
      result.then(
        (items) => settle({ status: 'ready', items }),
        () => settle({ status: 'error', items: [] }),
      );
    } else settle({ status: 'ready', items: result });
    return () => controller.abort();
  }, [key, vocabulary, owner, isWanted, exhausted, latestRange, setAnswer]);
  if (!answer || !vocabulary || answer.query === key) return answer?.query === key ? answer : null;
  // Until this commit's effect asks again, before anything paints, the vocabulary's last answer
  // holds the list open, so it does not close and reopen on every key typed.
  return answer.vocabulary === vocabulary.key ? answer : null;
}

function isForwardTab(event: KeyboardEvent): boolean {
  return event.key === 'Tab' && !event.shiftKey;
}

function isAcceptKey(event: KeyboardEvent, isField: boolean): boolean {
  if (event.shiftKey || (isField && (event.ctrlKey || event.metaKey || event.altKey))) return false;
  return event.key === 'Enter' || event.key === 'Tab';
}

/** Whether the answer has something to show: options, or a host vocabulary's state. */
function hasContent(answer: Answer | null, range: TriggerRange | null): boolean {
  if (!answer || !range) return false;
  if (answer.items.length > 0) return true;
  if (isSpacedMiss(answer)) return false;
  return answer.status !== 'ready' || range.vocabulary.showsEmpty;
}

function findActiveTrigger(
  state: EditorState,
  vocabularies: readonly Vocabulary[],
  options: RichCompletionsOptions,
) {
  if (!options.isEditable) return null;
  const trigger = findTrigger(state, vocabularies);
  if (trigger && options.canTrigger && !options.canTrigger(toTextOffset(state.doc, trigger.from))) {
    return null;
  }
  return trigger;
}

function useEditorFocus() {
  const [hasFocus, setFocus] = useState(false);
  // A view focused before it heard focus, as one handed the focus as it mounts, has it already.
  useEditorEffect((view) => {
    if (view.hasFocus()) setFocus(true);
  }, []);
  useEditorEventListener('focus', () => (setFocus(true), false));
  useEditorEventListener('blur', () => (setFocus(false), false));
  return hasFocus;
}

/**
 * The rich composer's completions: `@` opens the mentions, `/` the commands and each host trigger
 * its own vocabulary, at the start of a line or after a space, for the query typed after the
 * character. While the list is open, the arrows move the active option (wrapping), Enter or Tab
 * insert it as a pill and Escape closes it until the next edit or caret move. It opens, and its
 * source is asked, only while the editor has focus.
 */
export function useRichCompletions(options: RichCompletionsOptions) {
  const state = useEditorState();
  const vocabularies = useStableVocabularies(options);
  const range = findActiveTrigger(state, vocabularies, options);
  const hasFocus = useEditorFocus();
  const [dismissedIn, setDismissedIn] = useState<EditorState | null>(null);
  const answer = useAnswer(range, options, hasFocus && dismissedIn !== state);
  const matches = answer?.items ?? [];
  const [active, setActive] = useStateFor(options.fieldOwner, {
    query: '',
    index: 0,
  });
  const shownRef = useRef(false);
  const listId = `${useId()}-completions`;
  const isOpen = hasFocus && hasContent(answer, range) && dismissedIn !== state;
  const query = toQueryKey(range);
  const activeIndex = active.query === query ? Math.min(active.index, matches.length - 1) : 0;
  const activeItem = isOpen ? matches[activeIndex] : undefined;

  const choose = useEditorEventCallback((view, item: RichCompletionItem) => {
    const current = findActiveTrigger(view.state, vocabularies, options);
    if (current && item.run) {
      view.dispatch(view.state.tr.delete(current.from, current.to));
    } else if (current) {
      replaceWithPill(view, { ...current, advancesCaret: Boolean(options.fieldOwner) }, item.pill);
    }
    view.focus();
    item.run?.();
  });

  const dismiss = () => {
    setDismissedIn(state);
    return true;
  };
  /** Tab while the list is dismissed shows it again without inserting. */
  const reveal = () => {
    const canReveal = hasFocus && hasContent(answer, range) && dismissedIn === state;
    if (canReveal) setDismissedIn(null);
    return canReveal;
  };

  /**
   * A standalone field takes only plain Enter and Tab on a visible option. Its host handles
   * submit shortcuts. In the message composer Enter and Tab wait, and Tab reopens a dismissed list.
   */
  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (event.isComposing) return false;
    const isField = options.fieldOwner !== undefined;
    if (!isOpen) return !isField && isForwardTab(event) && reveal();
    if (event.key === 'Escape') return dismiss();
    const isAccept = isAcceptKey(event, isField);
    if (!shownRef.current || !activeItem) return !isField && isAccept;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const count = matches.length;
    if (step !== undefined) setActive({ query, index: (activeIndex + step + count) % count });
    else if (isAccept) choose(activeItem);
    else return false;
    return true;
  };

  return {
    isOpen,
    kind: range?.vocabulary.kind,
    label: range?.vocabulary.label,
    status: answer?.status ?? 'ready',
    matches,
    activeItem,
    listId,
    choose,
    handleKeyDown,
    setShown: (shown: boolean) => {
      shownRef.current = shown;
    },
    close: () => setDismissedIn(state),
    setActiveKey: (key: string) =>
      setActive({ query, index: matches.findIndex((item) => item.id === key) }),
    contentAttributes: {
      'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox',
      'aria-controls': isOpen ? listId : undefined,
      'aria-activedescendant': activeItem
        ? getCompletionOptionId(listId, activeItem.id)
        : undefined,
    } as const,
  };
}
