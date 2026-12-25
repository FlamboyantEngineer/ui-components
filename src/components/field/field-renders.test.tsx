import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ComponentPropsWithRef, type ReactElement, useState } from 'react';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { BooleanField } from '../boolean-field/boolean-field.js';
import { CascaderField } from '../cascader-field/cascader-field.js';
import { Choice, ChoiceGroup } from '../choice-group/choice-group.js';
import { ColorField } from '../color-field/color-field.js';
import { ComboboxField } from '../combobox/combobox-field.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { FileField } from '../file-field/file-field.js';
import { MaskedTextField } from '../masked-text-field/masked-text-field.js';
import { NumberField } from '../number-field/number-field.js';
import { PeoplePicker } from '../people-picker/people-picker.js';
import { PeriodField } from '../period-field/period-field.js';
import { PinInput } from '../pin-input/pin-input.js';
import { RatingField } from '../rating-field/rating-field.js';
import { RelativeDateField } from '../relative-date-field/relative-date-field.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { SelectField } from '../select-field/select-field.js';
import { TextField } from '../text-field/text-field.js';
import { TimeZoneField } from '../time-zone-field/time-zone-field.js';

/** A field asks for its message each time it renders. */
type RenderCount = () => null;

const options = [{ id: 'a', label: 'First' }];
const onChange = () => {};
const choices = <Choice value="a">First</Choice>;
const files = [{ id: 'a', name: 'a.txt' }];
const path = ['a'];
const person = { id: 'a', name: 'Alex' };
const loadPeople = async () => [person];

const neighbours: readonly { name: string; draw: (onRender: RenderCount) => ReactElement }[] = [
  {
    name: 'TextField',
    draw: (onRender) => (
      <TextField label="Other" value="a" onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'MaskedTextField',
    draw: (onRender) => (
      <MaskedTextField
        label="Other"
        mask="99"
        value="1"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'NumberField',
    draw: (onRender) => (
      <NumberField label="Other" value={1} onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'BooleanField',
    draw: (onRender) => (
      <BooleanField label="Other" value onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'SelectField',
    draw: (onRender) => (
      <SelectField
        label="Other"
        options={options}
        value="a"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'DateTimeField',
    draw: (onRender) => (
      <DateTimeField
        label="Other"
        value="2026-03-02"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'RatingField',
    draw: (onRender) => (
      <RatingField label="Other" value={3} onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'RelativeDateField',
    draw: (onRender) => (
      <RelativeDateField
        label="Other"
        value="2026-03-02"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'ComboboxField',
    draw: (onRender) => (
      <ComboboxField
        label="Other"
        items={options}
        value="a"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'PeoplePicker',
    draw: (onRender) => (
      <PeoplePicker
        label="Other"
        loadItems={loadPeople}
        value={person.id}
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'TimeZoneField',
    draw: (onRender) => (
      <TimeZoneField
        label="Other"
        value="Europe/Paris"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'FileField',
    draw: (onRender) => (
      <FileField
        label="Other"
        value={files}
        onSelect={onChange}
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'PinInput',
    draw: (onRender) => (
      <PinInput label="Other" length={4} value="12" onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'ColorField',
    draw: (onRender) => (
      <ColorField label="Other" value="#336699" onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'CascaderField',
    draw: (onRender) => (
      <CascaderField
        label="Other"
        options={options}
        value={path}
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'PeriodField',
    draw: (onRender) => (
      <PeriodField label="Other" value="2026-03" onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'ChoiceGroup',
    draw: (onRender) => (
      <ChoiceGroup label="Other" value="a" onChange={onChange} renderMessage={onRender}>
        {choices}
      </ChoiceGroup>
    ),
  },
];

/** A form that holds its values in one state, as a host does. */
function ControlledForm({ draw }: { draw: () => ReactElement }) {
  const [text, setText] = useState('');
  return (
    <>
      <TextField label="Edited" value={text} onChange={setText} />
      {draw()}
      <output>{text}</output>
    </>
  );
}

async function expectNoRender(draw: () => ReactElement, onRender: Mock<RenderCount>) {
  const user = userEvent.setup();
  render(<ControlledForm draw={draw} />);
  const before = onRender.mock.calls.length;
  expect(before).toBeGreaterThan(0);
  await user.type(screen.getByRole('textbox', { name: 'Edited' }), 'note');
  expect(screen.getByRole('status')).toHaveTextContent('note');
  expect(onRender).toHaveBeenCalledTimes(before);
}

describe('Fields in a controlled form', () => {
  it.each(neighbours)(
    'UIC-FIELD-1.14 does not render $name for a change of another field',
    async ({ draw }) => {
      const onRender = vi.fn(() => null);
      await expectNoRender(() => draw(onRender), onRender);
    },
  );

  it('UIC-FIELD-1.14 does not render SegmentedChoice for a change of another field', async () => {
    const onRender = vi.fn(() => null);
    const drawGroup = (props: ComponentPropsWithRef<'div'>) => {
      onRender();
      return <div {...props} />;
    };
    const draw = () => (
      <SegmentedChoice
        aria-label="Other"
        options={options}
        value="a"
        onChange={onChange}
        render={drawGroup}
      />
    );
    await expectNoRender(draw, onRender);
  });
});
