'use client';

import { memo, type RefObject, startTransition, useEffect, useMemo, useState } from 'react';
import { useNow } from '../../core/clock.js';
import { useControllableState } from '../../core/controllable-state.js';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useLatest } from '../../utils/use-latest.js';
import type { FieldStateOptions } from '../field/field.js';
import {
  type SelectFieldOption,
  type SelectFieldProps,
  SelectListField,
  TriggerTextsContext,
} from '../select-field/select-field.js';
import {
  describeZones,
  describeZonesInSlices,
  isTimeZone,
  listPlatformZones,
  sortZones,
  type TimeZoneEntry,
} from './time-zones.js';
import { toZoneKeywords, toZoneLabel } from './zone-keywords.js';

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
  | 'searchKey'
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
   * The instant each zone's offset is read at, which daylight saving time changes. Defaults to now
   * by the provider's clock; before hydration, zones show without offsets.
   */
  referenceDate?: Date | undefined;
}

const quarterHour = 900_000;

/** How many of the longest labels are measured: the longest text is not always the widest. */
const measuredCount = 8;

/** The labels the trigger's width holds for from the first render: the longest offered and the chosen one. */
function useTriggerTexts(zones: readonly string[] | undefined, chosen: string | null): string[] {
  const longest = useMemo(
    () =>
      [...(zones ?? listPlatformZones())]
        .sort((a, b) => b.length - a.length)
        .slice(0, measuredCount)
        .map(toZoneLabel),
    [zones],
  );
  return useMemo(
    () => (chosen === null ? longest : [...longest, toZoneLabel(chosen)]),
    [longest, chosen],
  );
}

/** The listed zone as a select option: its identifier, then its offset and generic name. */
function toOption(entry: TimeZoneEntry): SelectFieldOption {
  const details = [entry.offsetText, entry.name].filter(Boolean).join(' · ');
  return {
    id: entry.id,
    label: toZoneLabel(entry.id),
    description: details || undefined,
    keywords: toZoneKeywords(entry),
  };
}

/**
 * The zones a closed field may show on its trigger: the chosen one, its default and committed value, each
 * once and only when the platform reads it as a zone. Restore and undo reach no other value
 * before the list first opens.
 */
function toClosedZones(
  chosen: string | null,
  { defaultValue, committedValue }: Pick<TimeZoneFieldProps, 'defaultValue' | 'committedValue'>,
): string[] {
  const ids = new Set<string>();
  for (const id of [chosen, defaultValue, committedValue]) {
    if (typeof id === 'string' && isTimeZone(id)) ids.add(id);
  }
  return [...ids];
}

/**
 * The options: until the list first opens only the zones the trigger may show (the value, the
 * default and the committed value), by their identifiers alone, so a field that stays closed
 * describes no zone; then every offered zone, described at the reference
 * instant (read to the quarter hour, which every offset change falls on) and in offset order. The
 * offered zones are described once for the list, and a change of the chosen zone describes that
 * zone alone.
 */
function useZoneOptions(
  props: TimeZoneFieldProps,
  { isOpened, chosen }: { isOpened: boolean; chosen: string | null },
): SelectFieldOption[] {
  const { locale } = useLocale();
  const instant = useReferenceInstant(props);
  const closed = toClosedZones(chosen, props).join('\u0000');
  const { zones } = props;
  const offered = useMemo(() => {
    const ids = isOpened ? (zones ?? listPlatformZones()) : [];
    return describeZones(ids, { locale, at: instant === null ? null : new Date(instant) });
  }, [isOpened, zones, locale, instant]);
  return useMemo(() => {
    if (!isOpened) {
      // The trigger shows the identifier alone; a value that is no zone shows as itself.
      return closed === ''
        ? []
        : closed.split('\u0000').map((id) => toOption({ ...undescribed, id }));
    }
    const isOffered = chosen === null || offered.some((entry) => entry.id === chosen);
    const extra = isOffered
      ? []
      : describeZones([chosen], { locale, at: instant === null ? null : new Date(instant) });
    return sortZones([...offered, ...extra]).map(toOption);
  }, [isOpened, offered, chosen, closed, locale, instant]);
}

/** The reference instant read to the quarter hour, which every offset change falls on. */
function useReferenceInstant(props: Pick<TimeZoneFieldProps, 'referenceDate'>): number | null {
  const now = useNow();
  const at = (props.referenceDate ?? now)?.getTime();
  return at !== undefined && Number.isFinite(at)
    ? Math.floor(at / quarterHour) * quarterHour
    : null;
}

/**
 * Once the pointer enters or focus reaches the trigger, describes the offered zones a slice at a
 * time, then marks the list prepared in a transition: the list is likely to open next, building it
 * then keeps the open itself quick, and no slice blocks the page for long. Opening first builds the
 * list at once from whatever the slices described.
 */
function usePrepareOnIntent(
  triggerRef: RefObject<HTMLElement | null>,
  { isPrepared, setPrepared }: { isPrepared: boolean; setPrepared: (isPrepared: true) => void },
  describe: (signal: AbortSignal) => Promise<void>,
) {
  const describeRef = useLatest(describe);
  useEffect(() => {
    const trigger = triggerRef.current;
    if (isPrepared || !trigger) return undefined;
    const controller = new AbortController();
    let isStarted = false;
    const prepare = () => {
      if (isStarted) return;
      isStarted = true;
      void describeRef.current(controller.signal).then(() => {
        if (!controller.signal.aborted) startTransition(() => setPrepared(true));
      });
    };
    trigger.addEventListener('pointerenter', prepare);
    trigger.addEventListener('focus', prepare);
    return () => {
      controller.abort();
      trigger.removeEventListener('pointerenter', prepare);
      trigger.removeEventListener('focus', prepare);
    };
  }, [triggerRef, isPrepared, setPrepared, describeRef]);
}

const undescribed: TimeZoneEntry = { id: '', offset: null, offsetText: '', name: '' };

function TimeZoneFieldContent(props: TimeZoneFieldProps) {
  const {
    zones: _zones,
    referenceDate: _reference,
    className,
    onOpenChange,
    onChange,
    ...rest
  } = props;
  const [isOpened, setOpened] = useState(Boolean(props.isOpen ?? props.defaultOpen));
  const [triggerRef, mergedTriggerRef] = useForwardedRef(props.triggerRef);
  // The list is described in slices and built in a transition when the trigger is pointed at or
  // focused, ahead of the open.
  const { locale } = useLocale();
  const instant = useReferenceInstant(props);
  usePrepareOnIntent(triggerRef, { isPrepared: isOpened, setPrepared: setOpened }, (signal) =>
    describeZonesInSlices(props.zones ?? listPlatformZones(), {
      locale,
      at: instant === null ? null : new Date(instant),
      signal,
    }),
  );
  // The zone the field shows, which the list always offers: the field reports each change it makes,
  // a restore, an undo and a form's reset included.
  const { committedValue, defaultValue = null } = props;
  const initial = committedValue === undefined ? defaultValue : committedValue;
  const [chosen, setChosen] = useControllableState<string | null>(props.value, initial);
  const options = useZoneOptions(props, {
    isOpened: isOpened || props.isOpen === true,
    chosen,
  });
  const triggerTexts = useTriggerTexts(props.zones, chosen);
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const { validate } = props;
  // Every option's id is a string, so the select's keys are the zone identifiers.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every option id is a string zone name, so the select's props fit
  const select = rest as SelectListProps;
  return (
    <TriggerTextsContext value={triggerTexts}>
      <SelectListField
        isFilterable
        virtualized
        {...select}
        className={mergeClassNames(timeZoneFieldHooks.className, className)}
        triggerRef={mergedTriggerRef}
        options={options}
        onChange={(value) => {
          const zone = value === null ? null : String(value);
          setChosen(zone);
          onChange?.(zone);
        }}
        validate={(value) =>
          value !== null && !isTimeZone(String(value))
            ? { severity: 'error', message: strings.timeZoneUnknown, validity: 'typeMismatch' }
            : validate?.(value === null ? null : String(value))
        }
        onOpenChange={(isOpen) => {
          if (isOpen) setOpened(true);
          onOpenChange?.(isOpen);
        }}
      />
    </TriggerTextsContext>
  );
}

/**
 * A field that chooses an IANA time zone from a searchable, virtualized list: each zone by its
 * identifier, with its offset at a reference instant and its generic name in the locale, in
 * offset order. The value, the form value and every callback use the identifier; a value the
 * platform does not read as a zone shows as itself and is invalid.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const TimeZoneField = /* @__PURE__ */ memo(
  TimeZoneFieldContent,
) as typeof TimeZoneFieldContent;
