import { act, fireEvent, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderInLocale } from '../../../test/date-field-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { DateTimeField } from './date-time-field.js';

/** A field of one time on a 12 hour clock, with its day period focused. */
function renderPeriod(locale: string, defaultValue: string, isReadOnly = false) {
  const onChange = vi.fn();
  renderInLocale(
    <DateTimeField
      label="Start"
      mode="time"
      hourCycle={12}
      defaultValue={defaultValue}
      isReadOnly={isReadOnly}
      onChange={onChange}
    />,
    locale,
  );
  const part = htmlElement(document.querySelector('[data-type="dayPeriod"]'));
  act(() => part.focus());
  return { part, onChange };
}

/** Text an input method composes, which changes the element before the field hears of it. */
function compose(part: HTMLElement, data: string) {
  const event = { inputType: 'insertCompositionText', data };
  fireEvent(part, new InputEvent('beforeinput', { ...event, bubbles: true }));
  part.textContent += data;
  fireEvent(part, new InputEvent('input', { ...event, bubbles: true }));
}

describe('Date time field day period', () => {
  it.each([
    ['ko-KR', '09:30', '오후', '21:30'],
    ['ko-KR', '09:30', '후', '21:30'],
    ['ko-KR', '09:30', 'p', '21:30'],
    ['ko-KR', '21:30', '오전', '09:30'],
    ['ko-KR', '21:30', 'a', '09:30'],
    ['ja-JP', '09:30', '午後', '21:30'],
    ['ja-JP', '21:30', '前', '09:30'],
    ['hu-HU', '09:30', 'du', '21:30'],
    ['hu-HU', '21:30', 'E', '09:30'],
    ['el-GR', '09:30', 'p', '21:30'],
    ['en-US', '09:30', 'p', '21:30'],
    ['en-US', '21:30', 'A', '09:30'],
  ])('UIC-DATE-TIME-FIELD-4.6 in %s turns %s into the time typed with %s', async (...row) => {
    const [locale, from, keys, to] = row;
    const user = userEvent.setup();
    const { onChange } = renderPeriod(locale, from);
    await user.keyboard(keys);
    expect(onChange.mock.calls).toEqual([[to]]);
  });

  it('UIC-DATE-TIME-FIELD-4.6 waits for the character that tells the two halves apart', async () => {
    const user = userEvent.setup();
    const { part, onChange } = renderPeriod('ko-KR', '21:30');
    await user.keyboard('오');
    expect(onChange).not.toHaveBeenCalled();
    expect(part).toHaveFocus();
    expect(part).toHaveTextContent('오후');
  });

  it('UIC-DATE-TIME-FIELD-4.6 takes the day period an input method composes', () => {
    const { part, onChange } = renderPeriod('ko-KR', '09:30');
    compose(part, 'ㅇ');
    compose(part, '오');
    expect(part).toHaveTextContent('오전');
    expect(onChange).not.toHaveBeenCalled();
    compose(part, '후');
    expect(onChange.mock.calls).toEqual([['21:30']]);
    expect(part).toHaveTextContent('오후');
  });

  it('UIC-DATE-TIME-FIELD-4.6 leaves a read-only day period as it is', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPeriod('ko-KR', '09:30', true);
    await user.keyboard('오후p');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Start' })).toHaveTextContent('오전');
  });
});
