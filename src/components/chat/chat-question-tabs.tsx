'use client';

import { type ReactNode, useId } from 'react';
import { CheckGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatQuestionStrings } from '../../core/strings/index.js';
import { readOwn } from '../../utils/read-own.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { PlainTabsList, Tabs, TabsContent, TabsTrigger } from '../tabs/tabs.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import {
  type ChatQuestionAnsweredMark,
  chatQuestionHooks as hooks,
  type ChatQuestionItem,
  isQuestionAnswered,
  type QuestionDraft,
} from './chat-question-model.js';

interface QuestionTabsProps {
  questions: readonly ChatQuestionItem[];
  drafts: Readonly<Record<string, QuestionDraft>>;
  /** The shown question's position from 0. */
  step: number;
  answeredMark: ChatQuestionAnsweredMark;
  onSelect: (id: string) => void;
  /** The shown question. */
  children: ReactNode;
}

/**
 * A pending card's questions as tabs, one per question labelled by its header, the shown one
 * selected; the counter after them; and the shown question in the panel. An answered question's
 * tab says so in its description and, with the `icon` mark, with a check before its label.
 */
export function QuestionTabs({
  questions,
  drafts,
  step,
  answeredMark,
  onSelect,
  children,
}: QuestionTabsProps) {
  const strings = useText(chatQuestionStrings);
  const answeredId = useId();
  const current = questions[step];
  const handover = useFocusHandover<HTMLDivElement>((parent) =>
    parent
      ?.closest('form')
      ?.querySelector<HTMLElement>(
        `[role="tab"][aria-selected="true"], .${hooks.slotClass('dismiss')}`,
      ),
  );
  if (!current) return null;
  return (
    <Tabs
      className={hooks.slotClass('tabs')}
      size="sm"
      selectedKey={current.id}
      onSelectionChange={(key) => onSelect(String(key))}
    >
      <PlainTabsList aria-label={strings.questionSteps} scrollButtons>
        {questions.map((item, index) => {
          const isAnswered = isQuestionAnswered(item, readOwn(drafts, item.id));
          return (
            <TabsTrigger
              key={item.id}
              ref={handover}
              id={item.id}
              {...hooks.slot('tab', { answered: isAnswered })}
              icon={isAnswered && answeredMark === 'icon' ? CheckGlyph : undefined}
              aria-describedby={isAnswered ? answeredId : undefined}
            >
              {item.header || strings.questionStep(index + 1)}
            </TabsTrigger>
          );
        })}
      </PlainTabsList>
      <span {...hooks.slot('progress')}>
        <span aria-hidden="true">{strings.questionCounter(step + 1, questions.length)}</span>
        <VisuallyHidden as="span">
          {strings.questionProgress(step + 1, questions.length)}
        </VisuallyHidden>
      </span>
      <span id={answeredId} hidden>
        {strings.questionAnsweredTab}
      </span>
      {/* One panel per tab, as the tabs register them by key; only the selected one renders. */}
      {questions.map((item) => (
        <TabsContent ref={handover} key={item.id} id={item.id} className={hooks.slotClass('panel')}>
          {item.id === current.id ? children : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}
