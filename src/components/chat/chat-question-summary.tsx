'use client';

import { type ReactNode, useMemo } from 'react';
import { CheckGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatQuestionStrings, contentStrings } from '../../core/strings/index.js';
import { Icon } from '../icon/icon.js';
import {
  type AnswerChoice,
  type ChatQuestionAnswer,
  chatQuestionHooks as hooks,
  type ChatQuestionItem,
  listAnswerChoices,
} from './chat-question-model.js';
import {
  readQuestionText,
  renderOptionDescription,
  useQuestionParse,
} from './chat-question-text.js';

/** One thing the reader answered: its label, the option's description, and a check after them. */
function SummaryChoice({ choice }: { choice: AnswerChoice }) {
  const parse = useQuestionParse();
  const description = useMemo(
    () => (choice.description ? renderOptionDescription(choice.description, parse) : null),
    [choice.description, parse],
  );
  return (
    <li {...hooks.slot('summary-choice')}>
      <span {...hooks.slot('summary-label')}>{choice.label}</span>
      {description ? <span {...hooks.slot('summary-description')}>{description}</span> : null}
      <Icon icon={CheckGlyph} className={hooks.slotClass('check')} />
    </li>
  );
}

/** What the reader answered to one question: a list of their choices, or "No answer". */
function SummaryAnswer({
  item,
  answer,
}: {
  item: ChatQuestionItem;
  answer: ChatQuestionAnswer | undefined;
}) {
  const strings = useText(chatQuestionStrings, contentStrings);
  const choices = answer ? listAnswerChoices(item, answer) : [];
  return (
    <dd {...hooks.slot('summary-answer')}>
      {choices.length > 0 ? (
        <ul {...hooks.slot('summary-choices')}>
          {choices.map((choice) => (
            <SummaryChoice key={choice.key} choice={choice} />
          ))}
        </ul>
      ) : (
        strings.questionNoAnswer
      )}
    </dd>
  );
}

/**
 * An answered card: each question's title with what the reader chose or wrote, each choice in its
 * own row with the option's description and a check.
 */
export function QuestionSummary({
  questions,
  answers = [],
}: {
  questions: readonly ChatQuestionItem[];
  answers?: readonly ChatQuestionAnswer[] | undefined;
}) {
  const parse = useQuestionParse();
  const titles = useMemo(
    () => questions.map((item) => readQuestionText(item.question, parse).title),
    [questions, parse],
  );
  return (
    <dl {...hooks.slot('summary')}>
      {questions.map((item, index) => (
        <div key={item.id} {...hooks.slot('summary-item')}>
          <dt {...hooks.slot('summary-question')}>{titles[index]}</dt>
          <SummaryAnswer
            item={item}
            answer={answers.find((answer) => answer.questionId === item.id)}
          />
        </div>
      ))}
    </dl>
  );
}

/** A dismissed card: its first question's title and a short "Dismissed". */
export function QuestionDismissal({ title }: { title: ReactNode }) {
  const strings = useText(chatQuestionStrings, contentStrings);
  return (
    <>
      {title ? <div {...hooks.slot('question')}>{title}</div> : null}
      <p {...hooks.slot('status')}>{strings.questionDismissed}</p>
    </>
  );
}
