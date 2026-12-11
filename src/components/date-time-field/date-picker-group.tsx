'use client';

// A date picker's framed group, with the previous value, the draft scope and step context, and the
// calendar button after the restore button's place.

import type { ReactNode, RefObject } from 'react';
import { CalendarGlyph } from '../../core/glyphs.js';
import { Glyph } from '../../core/provider.js';
import { Button as AriaButton, Group } from '../../primitives/index.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { FieldPreviousValue, FieldRestorePlace } from '../field/field.js';
import { DateDraftScope } from './date-draft.js';
import { DateStepContext, type useDateEntry } from './date-entry.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import type { DatePickerControlProps } from './date-time-pickers.js';

export function PreviousValue({ previous }: { previous: string | null }) {
  return previous ? (
    <FieldPreviousValue className={hooks.slotClass('previous')}>{previous}</FieldPreviousValue>
  ) : null;
}

type DateEntry = ReturnType<typeof useDateEntry>;

/**
 * A picker's framed group: the previous value while dirty, the segments and the button. `root` is
 * the group element, for the draft's form reset and for telling a typed change from a pick.
 */
export function DateGroup({
  root,
  entry,
  state,
  control,
  previous,
  isHeld,
  children,
}: Pick<DatePickerControlProps, 'state' | 'control' | 'previous'> & {
  root: RefObject<HTMLElement | null>;
  entry: DateEntry;
  /** Whether the picker holds a typed date it cannot report yet (`useHeldDraft`). */
  isHeld: boolean;
  children: ReactNode;
}) {
  const ref = useMergedRefs<HTMLElement>(control.ref, root);
  return (
    <Group className={hooks.slotClass('group')} ref={ref} onKeyDownCapture={entry.onKeyDown}>
      <PreviousValue previous={previous} />
      <DateDraftScope state={state} root={root} isHeld={isHeld}>
        <DateStepContext value={entry.runStep}>{children}</DateStepContext>
      </DateDraftScope>
    </Group>
  );
}

/** The field's restore button, inside the frame before the calendar button, and the calendar button. */
export function CalendarButton() {
  return (
    <>
      <FieldRestorePlace />
      <AriaButton className={hooks.slotClass('button')}>
        <Glyph icon={CalendarGlyph} />
      </AriaButton>
    </>
  );
}
