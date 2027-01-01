'use client';

import type { KeyboardEvent, Ref } from 'react';
import { ChevronDownGlyph, CloseGlyph } from '../../core/glyphs.js';
import { Glyph } from '../../core/provider.js';
import {
  Button as AriaButton,
  ButtonContext,
  SelectValueContext,
  useIsHidden,
  useSlottedContext,
} from '../../primitives/index.js';
import { Button } from '../button/button.js';
import { FieldPreviousValue, FieldRestorePlace, PickerSwatch } from '../field/field.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { TruncationTooltip } from '../tooltip/tooltip.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import type { ChosenSelectOption } from './select-options.js';

interface SelectTriggerProps {
  ref: Ref<HTMLButtonElement>;
  /** The value label, whose font the select measures its labels in. */
  labelRef: Ref<HTMLSpanElement>;
  /** The chosen option of a single select. A multiple select shows its choices as chips. */
  chosen: ChosenSelectOption | null;
  /** A multiple select's count of its choices (`2 selected`), shown in place of the placeholder. */
  summary: string | null;
  /** The committed option a single select's edit replaced, shown before the current one. */
  previous: ChosenSelectOption | null;
  placeholder: string;
  /** Names the clear button after the trigger; `null` draws none. */
  clearLabel: string | null;
  onClear: () => void;
  /** Handles keys before the select does, to open the filter from a printable key. */
  onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void;
}

function OptionIcon({ option }: { option: ChosenSelectOption }) {
  return (
    <>
      {option.icon ? (
        <Icon {...toIconProps(option.icon)} className={hooks.slotClass('value-icon')} />
      ) : null}
      <PickerSwatch color={option.swatch} className={hooks.slotClass('value-swatch')} />
    </>
  );
}

/**
 * The frame of a select field: the previous value while a single select is dirty, then the trigger
 * with the chosen option's icon and label (a multiple select's count, or the placeholder) and a
 * chevron, then the clear button. The value element is
 * the one React Aria names the trigger with, so the trigger reads as its value and the field's
 * label; the previous value stays outside the button, readable on its own.
 */
export function SelectTrigger(props: SelectTriggerProps) {
  // Where the select only builds its collection, the trigger draws nothing.
  return useIsHidden() ? null : <TriggerFrame {...props} />;
}

function TriggerFrame({
  ref,
  labelRef,
  chosen,
  previous,
  placeholder,
  summary,
  clearLabel,
  onClear,
  onKeyDownCapture,
}: SelectTriggerProps) {
  const valueProps = useSlottedContext(SelectValueContext);
  return (
    <div {...hooks.slot('frame')} onKeyDownCapture={onKeyDownCapture}>
      {previous ? (
        <FieldPreviousValue className={hooks.slotClass('previous')}>
          <OptionIcon option={previous} />
          {previous.label}
        </FieldPreviousValue>
      ) : null}
      <AriaButton ref={ref} {...hooks.slot('trigger')}>
        <span
          {...hooks.slot('value', {
            placeholder: !chosen && !summary,
            missing: chosen?.isMissing,
          })}
          id={valueProps?.id}
        >
          {chosen ? <OptionIcon option={chosen} /> : null}
          <TruncationTooltip {...hooks.slot('value-label')} ref={labelRef}>
            {chosen?.label ?? summary ?? placeholder}
          </TruncationTooltip>
        </span>
        <Glyph icon={ChevronDownGlyph} className={hooks.slotClass('chevron')} />
      </AriaButton>
      <FieldRestorePlace />
      {clearLabel ? (
        // Inside the select every button would otherwise take the trigger's props.
        <ButtonContext value={null}>
          <Button
            className={hooks.slotClass('clear')}
            icon={CloseGlyph}
            label={clearLabel}
            variant="bare"
            size="xs"
            onPress={onClear}
          />
        </ButtonContext>
      ) : null}
    </div>
  );
}
