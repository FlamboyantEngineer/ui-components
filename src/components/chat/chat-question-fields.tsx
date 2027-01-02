'use client';

import { type KeyboardEvent, useMemo } from 'react';
import { CheckGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatQuestionStrings } from '../../core/strings/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { hasModifier } from '../../utils/key-chords.js';
import { Badge } from '../badge/badge.js';
import { Icon } from '../icon/icon.js';
import { QuestionnaireChoice, useQuestionnaireItem } from '../questionnaire/questionnaire.js';
import { PlainTextField } from '../text-field/text-field.js';
import {
  chatQuestionHooks as hooks,
  type ChatQuestionOption,
  type QuestionDraft,
} from './chat-question-model.js';
import { renderOptionDescription, useQuestionParse } from './chat-question-text.js';

interface QuestionTextFieldProps {
  /** The slot the field fills: the free-text answer or the words for Other. */
  slot: 'text' | 'other';
  /** Names the field. */
  label: string;
  draft: QuestionDraft;
  onDraftChange: (draft: QuestionDraft) => void;
  /** Shows the field's validation now rather than once focus leaves it. */
  isRevealed: boolean;
  autoFocus?: boolean | undefined;
  /** A text area the reader can drag taller, where Shift+Enter starts a new line. */
  multiline?: boolean | undefined;
}

interface ChoiceOptionProps {
  option: ChatQuestionOption;
  isSelected: boolean;
  /** The option is the "Other" choice. */
  isOther?: boolean | undefined;
  /** The question takes one option, so a chosen one shows a check after its label. */
  isSingle?: boolean | undefined;
}

/** Enter outside an input method's composition: `plain` without a modifier, else `modified`. */
function readEnter(event: KeyboardEvent): 'plain' | 'modified' | null {
  if (event.key !== 'Enter' || isComposingKey(event.nativeEvent)) return null;
  return hasModifier(event) ? 'modified' : 'plain';
}

/**
 * A required field for the reader's own words, on one line or, with `multiline`, in a text area,
 * read-only with its questionnaire. Its committed value follows its value, so it is never dirty: no
 * restore button, and Escape stays with the conversation around it. Enter goes on to the next
 * question, or submits from the last, while the reader can answer; in a text area Enter with a
 * modifier keeps its native meaning, so Shift+Enter starts a new line.
 */
export function QuestionTextField({
  slot,
  label,
  draft,
  onDraftChange,
  isRevealed,
  autoFocus,
  multiline,
}: QuestionTextFieldProps) {
  const strings = useText(chatQuestionStrings);
  const { questionnaire } = useQuestionnaireItem('QuestionTextField');
  const { isReadOnly } = questionnaire;
  return (
    <PlainTextField
      className={hooks.slotClass(slot)}
      label={label}
      labelLayout="control-only"
      placeholder={strings.questionAnswerPlaceholder}
      value={draft.otherText}
      tracksChanges={false}
      onChange={(otherText) => onDraftChange({ ...draft, otherText })}
      isReadOnly={isReadOnly}
      isRequired={!isReadOnly}
      validationMode={isRevealed ? 'immediate' : 'blur'}
      autoFocus={autoFocus}
      multiline={multiline}
      onKeyDown={(event) => {
        const enter = readEnter(event);
        if (enter === null || (multiline && enter === 'modified')) return;
        // No Enter submits the form natively: only a plain one goes on, through the questionnaire.
        event.preventDefault();
        if (enter === 'plain' && !isReadOnly) questionnaire.advance();
      }}
    />
  );
}

/**
 * One option, a `QuestionnaireChoice`: its radio or checkbox, named by the label and the
 * "Recommended" badge, and described by the option's description, drawn as Markdown. A chosen
 * option of a single-choice question ends with a check.
 */
export function ChoiceOption({ option, isSelected, isOther, isSingle }: ChoiceOptionProps) {
  const strings = useText(chatQuestionStrings);
  const parse = useQuestionParse();
  const description = useMemo(
    () => (option.description ? renderOptionDescription(option.description, parse) : null),
    [option.description, parse],
  );
  return (
    <QuestionnaireChoice
      {...hooks.slot('option', {
        selected: isSelected,
        recommended: option.isRecommended,
        other: isOther,
      })}
      value={option.id}
      description={
        description ? (
          <span className={hooks.slotClass('description')}>{description}</span>
        ) : undefined
      }
    >
      {option.label}
      {option.isRecommended ? (
        <>
          {' '}
          <Badge size="sm" tone="info" className={hooks.slotClass('recommended')}>
            {strings.questionRecommended}
          </Badge>
        </>
      ) : null}
      {isSingle && isSelected ? (
        <Icon icon={CheckGlyph} className={hooks.slotClass('check')} />
      ) : null}
    </QuestionnaireChoice>
  );
}
