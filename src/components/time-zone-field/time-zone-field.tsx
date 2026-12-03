'use client';

import { useMemo, useState } from 'react';
import { useGetNow, useIsClockReadable } from '../../core/clock.js';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useUiStrings } from '../../core/provider.js';
import { useLocale } from '../../primitives/index.js';
import { type FieldStateOptions, useFieldControl } from '../field/field.js';
import {
  type SelectFieldOption,
  type SelectFieldProps,
  SelectListFieldBody,
} from '../select-field/select-field.js';
import {
  describeZones,
  isTimeZone,
  listPlatformZones,
  sortZones,
  type TimeZoneEntry,
} from './time-zones.js';

const timeZoneFieldHooks = createHooks('time-zone-field', []);

type SelectListProps = Exclude<SelectFieldProps<'single'>, { mode: 'tree' | 'native' }>;

/** The select props a time zone field passes on: all but its options and its value's type. */
type PassedProps = Omit<
  SelectListProps,
  | keyof FieldStateOptions<Key | null>
  | 'options'
  | 'mode'
  | 'selectionMode'
  | 'emptyLabel'
  | 'loadItems'
  | 'minSearchLength'
  | 'searchDelay'
  | 'chipPlacement'
  | 'isMixed'
  | 'maxValues'
  | 'renderOption'
>;

export interface TimeZoneFieldProps extends PassedProps, FieldStateOptions<string | null> {
  /**
   * The IANA identifiers offered, such as a host's supported set, in any order. Defaults to every
   * zone the platform lists. A chosen zone outside them that the platform reads is offered too.
   */
  zones?: readonly string[] | undefined;
  /**
   * The exact instant for each zone’s offset. Without it the provider clock is read to the quarter
   * hour and the field shows names without offsets before hydration.
   */
  referenceDate?: Date | undefined;
}

const quarterHour = 900_000;

/** The listed zone as a select option: its identifier, then its offset and generic name. */
function toOption(entry: TimeZoneEntry): SelectFieldOption {
  const details = [entry.offsetText, entry.name].filter(Boolean).join(' · ');
  return { id: entry.id, label: entry.id.replaceAll('_', ' '), description: details || undefined };
}

/**
 * The options: until the list first opens only the chosen zone, so a field that stays closed
 * describes one zone; then every offered zone, in offset order. The offered zones are described
 * once for the reference instant, and a change of the chosen zone describes that zone alone.
 */
function useZoneOptions(
  props: TimeZoneFieldProps,
  isOpened: boolean,
  chosen: string | null,
): SelectFieldOption[] {
  const { locale } = useLocale();
  const getNow = useGetNow();
  const canReadClock = useIsClockReadable();
  const at =
    props.referenceDate?.getTime() ??
    (canReadClock ? Math.floor(getNow().getTime() / quarterHour) * quarterHour : NaN);
  const instant = Number.isFinite(at) ? at : null;
  const { zones } = props;
  const offered = useMemo(() => {
    const ids = isOpened ? (zones ?? listPlatformZones()) : [];
    return describeZones(ids, locale, instant === null ? null : new Date(instant));
  }, [isOpened, zones, locale, instant]);
  return useMemo(() => {
    const isOffered = chosen === null || offered.some((entry) => entry.id === chosen);
    const extra = isOffered
      ? []
      : describeZones([chosen], locale, instant === null ? null : new Date(instant));
    return sortZones([...offered, ...extra]).map(toOption);
  }, [offered, chosen, locale, instant]);
}

/**
 * A field that chooses an IANA time zone from a searchable, virtualized list: each zone by its
 * identifier, with its offset at a reference instant and its generic name in the locale, in
 * offset order. The value, the form value and every callback use the identifier; a value the
 * platform does not read as a zone shows as itself and is invalid.
 */
export function TimeZoneField(props: TimeZoneFieldProps) {
  const { zones: _zones, referenceDate: _reference, ...fieldProps } = props;
  const strings = useUiStrings();
  const { field, state, rest } = useFieldControl<string | null, typeof fieldProps>(fieldProps, {
    initialValue: null,
    emptyValue: null,
    isEmpty: (value) => value === null || value === '',
    check: (value) =>
      value !== null && !isTimeZone(value)
        ? { severity: 'error', message: strings.timeZoneUnknown, validity: 'typeMismatch' }
        : null,
  });
  const [isOpened, setOpened] = useState(Boolean(props.isOpen ?? props.defaultOpen));
  const options = useZoneOptions(props, isOpened || props.isOpen === true, state.value);
  return (
    <SelectListFieldBody
      filterable
      virtualized
      {...rest}
      field={{
        ...field,
        className: mergeClassNames(timeZoneFieldHooks.className, field.className),
      }}
      state={state}
      options={options}
      onOpenChange={(isOpen) => {
        if (isOpen) setOpened(true);
        props.onOpenChange?.(isOpen);
      }}
    />
  );
}
