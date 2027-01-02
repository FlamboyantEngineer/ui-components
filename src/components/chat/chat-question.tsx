'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import type { BaseProps, CallbackResult, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatQuestionStrings, commonStrings } from '../../core/strings/index.js';
import { containsFocus, isFocusLost } from '../../utils/focus-target.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useFrameFlag } from '../../utils/use-frame-flag.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import type { MarkdownParseOptions } from '../markdown/markdown-inlines.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { useCardRequest } from './chat-card-request.js';
import { usePartStateKey } from './chat-part-state.js';
import {
  type ChatQuestionAnswer,
  type ChatQuestionAnsweredMark,
  type ChatQuestionData,
  chatQuestionHooks as hooks,
} from './chat-question-model.js';
import { PendingQuestions, type QuestionRequestKind } from './chat-question-pending.js';
import { QuestionDismissal, QuestionSummary } from './chat-question-summary.js';
import {
  QuestionMarkdownContext,
  readQuestionText,
  useQuestionMarkdown,
} from './chat-question-text.js';
import { useRetainedStateReset } from './use-retained-state.js';

/** No schemes beside the default ones. */

export type {
  ChatQuestionAnswer,
  ChatQuestionAnsweredMark,
  ChatQuestionData,
  ChatQuestionItem,
  ChatQuestionOption,
  ChatQuestionSelectionMode,
  ChatQuestionStatus,
} from './chat-question-model.js';

export interface ChatQuestionProps extends RefProps<HTMLDivElement>, BaseProps, ChatQuestionData {
  /** Identifies the card, and is its root element's id. */
  id: string;
  /**
   * Receives the answers, one per question in order, when the reader submits. A returned promise
   * locks the card until it settles; a rejection keeps the answers and shows why. Without it a
   * pending card is read-only.
   */
  onSubmit?: ((answers: ChatQuestionAnswer[]) => CallbackResult) | undefined;
  /** Draws a Dismiss button that calls this; a returned promise is awaited like `onSubmit`'s. */
  onDismiss?: (() => CallbackResult) | undefined;
  /**
   * How the tab of an answered question shows it: `icon` (the default) draws a check before its
   * label; `style` draws nothing, leaving the tab's `data-answered` to the stylesheet.
   */
  answeredMark?: ChatQuestionAnsweredMark | undefined;
  /**
   * How images in the questions, descriptions and previews show: `link` (the default) loads
   * nothing, each image a link to its source; `show` loads them.
   */
  images?: MarkupImagePolicy | undefined;
  /**
   * Makes each web address written as plain text in the questions and descriptions a link of the
   * same words (UIC-MARKDOWN-1.15). Defaults to `false`.
   */
  webLinks?: boolean | undefined;
  /** Links of the host's own schemes kept in the questions and descriptions (UIC-MARKDOWN-1.16). */
  linkSchemes?: readonly string[] | undefined;
}

/**
 * Once the reader's Submit or Dismiss has settled the card, keeps focus in it: the button they
 * pressed leaves with the pending card, so focus moves to the card unless it went elsewhere.
 */
function useSettledFocus(status: ChatQuestionData['status']) {
  const rootRef = useRef<HTMLDivElement>(null);
  const isSettling = useRef(false);
  useLayoutEffect(() => {
    if (status === 'pending' || !isSettling.current) return;
    isSettling.current = false;
    const root = rootRef.current;
    if (root && (isFocusLost(root) || containsFocus(root))) {
      root.focus();
    }
  }, [status]);
  const settle = () => {
    isSettling.current = true;
  };
  return { rootRef, settle };
}

/**
 * The card's name, from the words of its first question's title, and that title for a dismissed
 * card.
 */
function useCardName(questions: ChatQuestionData['questions'], parse: MarkdownParseOptions) {
  const strings = useText(chatQuestionStrings);
  const first = questions[0]?.question;
  const text = useMemo(
    () => (first === undefined ? undefined : readQuestionText(first, parse)),
    [first, parse],
  );
  return {
    name: text === undefined ? undefined : strings.questionAsked(text.words, questions.length),
    title: text?.title,
  };
}

/**
 * An inline card in which an agent asks the reader one or several questions: a `group` named from
 * the first question, answered by radios, checkboxes or the reader's own words and submitted
 * together, read-only without `onSubmit`. A pending card announces itself politely once and is
 * locked while the answers or the dismissal it sent are unsettled; an answered card sums up the
 * answers and a dismissed one says so.
 */
export function ChatQuestion({
  ref,
  id,
  questions,
  status,
  answers,
  onSubmit,
  onDismiss,
  answeredMark = 'icon',
  images = 'link',
  webLinks = false,
  linkSchemes,
  className,
  ...rest
}: ChatQuestionProps) {
  const stateKey = usePartStateKey(id);
  const strings = useText(chatQuestionStrings, commonStrings);
  const { rootRef, settle } = useSettledFocus(status);
  const rootRefs = useMergedRefs(rootRef, ref);
  // The live region is on the page for a frame before its text arrives, so the text is announced.
  const isAnnounced = useFrameFlag(status === 'pending', rootRef);
  const markdown = useQuestionMarkdown(images, webLinks, linkSchemes);
  const { name, title } = useCardName(questions, markdown.parse);
  const isPending = status === 'pending';
  const requestKey = `question-request:${stateKey}`;
  useRetainedStateReset(
    [`question-drafts:${stateKey}`, `question-step:${stateKey}`, requestKey],
    !isPending,
  );
  const request = useCardRequest<QuestionRequestKind>(requestKey, isPending ? stateKey : undefined);
  const send = (kind: QuestionRequestKind, action: () => CallbackResult) => {
    try {
      void request.run(kind, () => {
        settle();
        return action();
      });
    } catch {
      // The card shows the failure itself.
    }
  };
  const { failure } = request;
  const failed = { submit: strings.questionSubmitFailed, dismiss: strings.actionFailed };
  const data = {
    status,
    stepped: questions.length > 1,
    submitting: request.running !== null,
    answeredMark,
  };
  return (
    <div
      {...hooks.root({ className, props: rest, data })}
      id={id}
      ref={rootRefs}
      role="group"
      aria-label={name}
      tabIndex={isPending ? undefined : -1}
    >
      <QuestionMarkdownContext value={markdown}>
        {isPending ? (
          <PendingQuestions
            key={stateKey}
            retainKey={stateKey}
            questions={questions}
            running={request.running}
            failure={failure && toErrorMessage(failure.reason, failed[failure.kind])}
            answeredMark={answeredMark}
            onSubmit={onSubmit && ((given) => send('submit', () => onSubmit(given)))}
            onDismiss={onDismiss && (() => send('dismiss', onDismiss))}
          />
        ) : null}
        {status === 'answered' ? <QuestionSummary questions={questions} answers={answers} /> : null}
        {status === 'dismissed' ? <QuestionDismissal title={title} /> : null}
      </QuestionMarkdownContext>
      {isPending ? (
        <VisuallyHidden as="span" className={hooks.slotClass('announcement')} role="status">
          {isAnnounced ? name : null}
        </VisuallyHidden>
      ) : null}
    </div>
  );
}
