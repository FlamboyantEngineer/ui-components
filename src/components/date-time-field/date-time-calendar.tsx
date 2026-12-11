'use client';

import { type ReactNode, useContext } from 'react';
import { useGetNow, useTimeZone } from '../../core/clock.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import { Dialog, OverlayTriggerStateContext, Popover } from '../../primitives/index.js';
import { DEFAULT_DROPDOWN_OFFSET, DEFAULT_OVERLAY_GUTTER } from '../../utils/overlay-defaults.js';
import { Button } from '../button/button.js';
import { PopoverPresence } from '../popover/popover.js';
import { useLayerZIndex } from '../portal/portal.js';
import { useCalendarAnchoring } from './calendar-anchoring.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import type { DateControlSettings } from './date-time-pickers.js';
import { currentDateValue, type DateFieldValue, type DateTimeFieldMode } from './date-values.js';

/** A named value offered beside the calendar, such as `Last 7 days`. */
export interface DateTimeFieldPreset<V> {
  label: string;
  /** The value the preset sets, in the field's format. */
  value: V;
}

interface CalendarPopoverProps {
  mode: DateTimeFieldMode;
  settings: DateControlSettings;
  onPick: (value: DateFieldValue) => void;
  children: ReactNode;
}

/**
 * Picks a value and closes the picker, unless the field refuses the value, as it stands when
 * chosen: then the picker stays open on the current value.
 */
function usePick(onPick: (value: DateFieldValue) => void, settings: DateControlSettings) {
  const overlay = useContext(OverlayTriggerStateContext);
  return (value: DateFieldValue) => {
    if (!settings.isPickable(value)) return;
    onPick(value);
    overlay?.close();
  };
}

/** The caller's presets beside the calendar; one the field would refuse is disabled. */
function DatePresets({ settings, onPick }: Pick<CalendarPopoverProps, 'settings' | 'onPick'>) {
  const pick = usePick(onPick, settings);
  if (settings.presets.length === 0) return null;
  return (
    <div {...hooks.slot('presets')}>
      {settings.presets.map((preset, index) => (
        <Button
          // Labels may repeat or change with the locale: a preset is its place and its value.
          key={`${index} ${JSON.stringify(preset.value)}`}
          variant="ghost"
          size="sm"
          className={hooks.slotClass('preset')}
          isDisabled={!settings.isPickable(preset.value)}
          onPress={() => pick(preset.value)}
        >
          {preset.label}
        </Button>
      ))}
    </div>
  );
}

/**
 * The picker's quick actions: Today for a date, Now for a date and time, and Clear unless the field
 * is required. Each picks its value, read when pressed from the provider's clock and in its zone
 * (the field's `timeZone`, else the provider's), and closes the picker. Today and Now are disabled while the field
 * would refuse their value, and a value refused when pressed is not picked.
 */
function DateActions({ mode, settings, onPick }: Omit<CalendarPopoverProps, 'children'>) {
  const strings = useText(commonStrings, fieldStrings);
  const pick = usePick(onPick, settings);
  const getNow = useGetNow();
  const providerZone = useTimeZone();
  const zone = settings.localZone ?? providerZone;
  const current = (single: 'date' | 'date-time') =>
    currentDateValue(single, { ...settings, now: getNow(), zone });
  const action = (label: string, getValue: () => DateFieldValue, isDisabled = false) => (
    <Button
      variant="ghost"
      size="sm"
      className={hooks.slotClass('action')}
      isDisabled={isDisabled}
      onPress={() => pick(getValue())}
    >
      {label}
    </Button>
  );
  return (
    <div {...hooks.slot('actions')}>
      {mode === 'date'
        ? action(strings.today, () => current('date'), !settings.isPickable(current('date')))
        : null}
      {mode === 'date-time'
        ? action(
            strings.now,
            () => current('date-time'),
            !settings.isPickable(current('date-time')),
          )
        : null}
      {settings.isRequired ? null : action(strings.clear, () => null, !settings.canClear)}
    </div>
  );
}

/**
 * The picker's nonmodal popover on the `dropdown` layer: a dialog holding the presets, the calendar
 * and the actions. The page stays scrollable under it while it follows its group.
 */
export function CalendarPopover({ mode, settings, onPick, children }: CalendarPopoverProps) {
  const zIndex = useLayerZIndex('dropdown');
  const { state, ...anchoring } = useCalendarAnchoring();
  return (
    <>
      <PopoverPresence />
      <OverlayTriggerStateContext value={state}>
        <Popover
          {...anchoring}
          isNonModal
          {...hooks.slot('popover', { layer: 'dropdown' })}
          offset={DEFAULT_DROPDOWN_OFFSET}
          containerPadding={DEFAULT_OVERLAY_GUTTER}
          style={{ zIndex }}
        >
          <Dialog className={hooks.slotClass('dialog')}>
            <DatePresets settings={settings} onPick={onPick} />
            {children}
            <DateActions mode={mode} settings={settings} onPick={onPick} />
          </Dialog>
        </Popover>
      </OverlayTriggerStateContext>
    </>
  );
}
