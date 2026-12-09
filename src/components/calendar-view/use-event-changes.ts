'use client';

// A calendar's event changes: whether the host allows each, the event menus, and the
// event drags (specs/CALENDAR-VIEW.md, UIC-CALENDAR-VIEW-5 and 6).

import { useCallback, useMemo } from 'react';
import { useLatest } from '../../utils/use-latest.js';
import type { CalendarEventContext } from './calendar-event.js';
import {
  type CalendarEventChange,
  type CalendarEventDragMode,
  useEventHandles,
} from './calendar-event-handles.js';
import type { CalendarEventMenuContext } from './calendar-event-menu.js';
import type { PlacedEvent } from './calendar-layout.js';
import type { CalendarViewEvent, CalendarViewMode, CalendarViewProps } from './calendar-view.js';
import type { CalendarFormat } from './use-calendar-format.js';

/**
 * Whether the reader may make a change to an event: only while the host takes changes, never to a
 * read-only event, and as `canChangeEvent` answers.
 */
function useChangeCheck({
  onEventChange,
  canChangeEvent,
}: Pick<CalendarViewProps, 'onEventChange' | 'canChangeEvent'>) {
  const takesChanges = onEventChange !== undefined;
  return useCallback(
    (event: CalendarViewEvent, change: CalendarEventChange) =>
      takesChanges && event.isReadOnly !== true && (canChangeEvent?.(event, change) ?? true),
    [takesChanges, canChangeEvent],
  );
}

/** What a calendar's events share (their menus, handles and actions), and the events to draw with a drag's preview. */
export function useEventChanges(
  props: Pick<
    CalendarViewProps,
    | 'onEventChange'
    | 'canChangeEvent'
    | 'onEventMenuAction'
    | 'eventMenuIcons'
    | 'timeZone'
    | 'onEventAction'
  > & {
    eventMenu: NonNullable<CalendarViewProps['eventMenu']>;
    eventDragMode: CalendarEventDragMode;
    mode: CalendarViewMode;
    timeZone: string;
    onFocusedChange: (date: string) => void;
  },
  { placed, format }: { placed: PlacedEvent[]; format: CalendarFormat },
) {
  const { mode, timeZone, onFocusedChange } = props;
  const allows = useChangeCheck(props);
  const handles = useEventHandles({
    events: placed,
    mode,
    dragMode: props.eventDragMode,
    timeZone,
    onEventChange: props.onEventChange,
    allows,
    onMoved: onFocusedChange,
  });
  const { eventMenu, eventMenuIcons } = props;
  // Read when a menu entry is chosen, so a handler written inline keeps the menus' context.
  const onEventMenuAction = useLatest(props.onEventMenuAction);
  const menu = useMemo<CalendarEventMenuContext>(
    () => ({
      entries: eventMenu,
      onAction: (key, event) => onEventMenuAction.current?.(key, event),
      icons: eventMenuIcons,
      isEditable: (event) => allows(event, 'edit'),
    }),
    [eventMenu, onEventMenuAction, eventMenuIcons, allows],
  );
  // Read when an event is pressed, so a handler written inline keeps every event's props.
  const onEventAction = useLatest(props.onEventAction);
  const event = useMemo<CalendarEventContext>(
    () => ({
      format,
      onEventAction: (key) => onEventAction.current?.(key),
      menu,
      handles: handles.context,
    }),
    [format, onEventAction, menu, handles.context],
  );
  return { event, drawn: handles.drawn };
}
