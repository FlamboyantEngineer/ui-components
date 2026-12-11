import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnaireSkip,
  QuestionnaireTitle,
} from './index.js';

/** The markup a server sends, as a document to query. */
function serverDocument(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

describe('Questionnaire on the server', () => {
  it('UIC-QUESTIONNAIRE-1.4 UIC-QUESTIONNAIRE-2.1 renders the status and actions its props give', () => {
    const view = renderToString(
      <Questionnaire items={['a', 'b']} currentKey="a" answers={{ a: ['x'], b: [] }}>
        <QuestionnaireItem name="a" isRequired>
          <QuestionnaireTitle>First</QuestionnaireTitle>
          <QuestionnaireChoices>
            <QuestionnaireChoice value="x">X</QuestionnaireChoice>
          </QuestionnaireChoices>
        </QuestionnaireItem>
        <QuestionnaireItem name="b">
          <QuestionnaireTitle>Second</QuestionnaireTitle>
        </QuestionnaireItem>
        <QuestionnaireActions>
          <QuestionnaireSkip />
          <QuestionnaireNext />
        </QuestionnaireActions>
      </Questionnaire>,
    );
    const page = serverDocument(view);
    const items = [...page.querySelectorAll('.ui-questionnaire__item')];
    expect(items.map((item) => item.getAttribute('data-status'))).toEqual([
      'answered',
      'unanswered',
    ]);
    expect(page.querySelector('.ui-questionnaire__skip')).toBeNull();
    expect(page.querySelector('.ui-questionnaire__next')).not.toBeNull();
  });
});
