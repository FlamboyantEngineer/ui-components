import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Badge } from '../../src/components/badge/badge.js';
import { Button } from '../../src/components/button/button.js';
import {
  CalendarView,
  type CalendarViewDay,
  type CalendarViewEvent,
  type CalendarViewMode,
} from '../../src/components/calendar-view/calendar-view.js';
import type {
  CalendarEventDragMode,
  CalendarEventMenuEntry,
} from '../../src/components/calendar-view/index.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { CopyGlyph, DeleteGlyph, EditGlyph } from '../../src/core/glyphs.js';
import { fr } from '../../src/core/locales/index.js';
import type { Key } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, mountLab, namesOf, StateMatrix } from './chrome/index.js';

/** A fixed clock, so today reads the same on every day: 18 March 2026, 10:30. */
const getNow = () => new Date(Date.UTC(2026, 2, 18, 10, 30));

const frame = (width: number): CSSProperties => ({ width, maxWidth: '100%' });

const events: CalendarViewEvent[] = [
  { id: 'trip', title: 'Trip to Lisbon', start: '2026-03-12', end: '2026-03-17', tone: 'info' },
  { id: 'fair', title: 'Trade fair', start: '2026-03-24', end: '2026-03-26', tone: 'warning' },
  { id: 'planning', title: 'Planning', start: '2026-03-16T09:00', end: '2026-03-16T10:30' },
  { id: 'lunch', title: 'Team lunch', start: '2026-03-18T12:00', end: '2026-03-18T13:00' },
  { id: 'review', title: 'Design review', start: '2026-03-18T12:30', end: '2026-03-18T14:00' },
  { id: 'call', title: 'Supplier call', start: '2026-03-18T16:00', end: '2026-03-18T16:30' },
  { id: 'release', title: 'Release 2.4', start: '2026-03-20', tone: 'success' },
  {
    id: 'audit',
    title: 'Audit',
    start: '2026-03-19T08:00',
    end: '2026-03-19T11:00',
    tone: 'danger',
  },
  { id: 'night', title: 'Maintenance window', start: '2026-03-19T22:00', end: '2026-03-20T02:00' },
  { id: 'demo', title: 'Demo', start: '2026-03-05T15:00', end: '2026-03-05T16:00' },
  { id: 'dentist', title: 'Dentist', start: '2026-03-27T08:30', end: '2026-03-27T09:15' },
  // Ends exactly at midnight: it occupies the 23rd only, also once made all-day.
  { id: 'backup', title: 'Evening backup', start: '2026-03-23T22:00', end: '2026-03-24T00:00' },
];

const crowded: CalendarViewEvent[] = [
  ...events,
  { id: 1, title: 'Standup', start: '2026-03-18T09:00', end: '2026-03-18T09:15' },
  { id: '1', title: 'Interview', start: '2026-03-18T11:00', end: '2026-03-18T12:00' },
  { id: 'retro', title: 'Retrospective', start: '2026-03-18T15:00', end: '2026-03-18T16:00' },
];

const editable: CalendarViewEvent[] = crowded.map((event) =>
  event.id === 'release' ? { ...event, title: 'Release 2.4 (locked)', isReadOnly: true } : event,
);

const editMenu: CalendarEventMenuEntry[] = [
  'edit',
  { id: 'duplicate', label: 'Duplicate' },
  { type: 'separator', id: 'host-actions' },
  { id: 'delete', label: 'Delete' },
];

/**
 * A host that owns its events and applies every change: Edit opens the editor, Duplicate and
 * Delete are its own entries, and a button removes Design review two seconds later, so the reader can
 * open its menu or editor first.
 */
function EditableCalendar() {
  const [items, setItems] = useState(editable);
  const [view, setView] = useState<CalendarViewMode>('month');
  const [log, setLog] = useState('No change yet');
  const copies = useRef(0);
  const act = (key: Key, event: CalendarViewEvent) => {
    if (key === 'duplicate') {
      copies.current += 1;
      const id = `${String(event.id)}-copy-${copies.current}`;
      setItems((current) => [...current, { ...event, id, title: `${event.title} (copy)` }]);
    }
    if (key === 'delete') setItems((current) => current.filter((item) => item.id !== event.id));
    setLog(`${String(key)} on ${event.title}`);
  };
  return (
    <div style={frame(900)} data-lab-demo="editing">
      <p>
        <Button
          size="sm"
          onPress={() =>
            window.setTimeout(
              () => setItems((current) => current.filter((item) => item.id !== 'review')),
              2000,
            )
          }
        >
          Remove Design review in two seconds
        </Button>
      </p>
      <CalendarView
        events={items}
        timeZone="UTC"
        getNow={getNow}
        defaultDate="2026-03-18"
        view={view}
        onViewChange={setView}
        eventMenu={editMenu}
        onEventMenuAction={act}
        onEventChange={(next, previous) => {
          setItems((current) => current.map((item) => (item.id === previous.id ? next : item)));
          setLog(`Saved ${next.title}: ${next.start} to ${next.end ?? next.start}`);
        }}
      />
      <output data-lab-output>{log}</output>
    </div>
  );
}

const iconMenu: CalendarEventMenuEntry[] = [
  'edit',
  { id: 'duplicate', label: 'Duplicate', icon: CopyGlyph },
  { id: 'share', label: 'Share' },
  { type: 'separator', id: 'host-actions' },
  { id: 'delete', label: 'Delete', icon: DeleteGlyph, tone: 'danger' },
];

/** Event menus whose Edit takes a host icon, beside host entries with and without icons. */
function IconMenuCalendar() {
  const [items, setItems] = useState(events.slice(0, 7));
  const [log, setLog] = useState('No action yet');
  return (
    <div style={frame(900)} data-lab-demo="menu-icons">
      <CalendarView
        events={items}
        timeZone="UTC"
        getNow={getNow}
        defaultDate="2026-03-18"
        eventMenu={iconMenu}
        eventMenuIcons={{ edit: EditGlyph }}
        onEventMenuAction={(key, event) => setLog(`${String(key)} on ${event.title}`)}
        onEventChange={(next, previous) =>
          setItems((current) => current.map((item) => (item.id === previous.id ? next : item)))
        }
      />
      <output data-lab-output>{log}</output>
    </div>
  );
}

const draggable: CalendarViewEvent[] = [
  { id: 'standup', title: 'Standup', start: '2026-11-02T09:00', end: '2026-11-02T09:30' },
  {
    id: 'early-round',
    title: 'First round',
    start: '2026-11-01T01:30',
    end: '2026-11-01T01:45',
  },
  {
    id: 'late-round',
    title: 'Second round',
    start: '2026-11-01T01:30:10.125-05:00',
    end: '2026-11-01T01:45:40.625-05:00',
  },
  { id: 'night-shift', title: 'Night shift', start: '2026-10-31T22:00', end: '2026-11-01T06:00' },
  { id: 'offsite', title: 'Offsite', start: '2026-11-03', end: '2026-11-05', tone: 'info' },
  {
    id: 'fixed',
    title: 'Fixed-length review',
    start: '2026-11-04T13:00',
    end: '2026-11-04T14:00',
    tone: 'warning',
  },
  {
    id: 'locked',
    title: 'Locked audit',
    start: '2026-11-05T10:00',
    end: '2026-11-05T11:30',
    tone: 'danger',
    isReadOnly: true,
  },
  { id: 'deadline', title: 'Deadline', start: '2026-11-06' },
  // A crowded Wednesday: blocks side by side and bars in two lanes.
  { id: 'pairing', title: 'Pairing', start: '2026-11-04T12:30', end: '2026-11-04T14:30' },
  { id: 'interview', title: 'Interview', start: '2026-11-04T13:30', end: '2026-11-04T15:00' },
  { id: 'sprint', title: 'Sprint', start: '2026-11-04', end: '2026-11-06', tone: 'success' },
];

/**
 * Editable events in New York, the week the clocks go back, in the drag mode the reader picks:
 * Locked audit is read-only, and Fixed-length review never changes its length.
 */
function DraggableCalendar() {
  const [items, setItems] = useState(draggable);
  const [log, setLog] = useState('No change yet');
  const [dragMode, setDragMode] = useState<CalendarEventDragMode>('move');
  const [isDeclining, setDeclining] = useState(false);
  const [isTicking, setTicking] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isTicking) return undefined;
    const timer = window.setInterval(() => setTick((tick) => tick + 1), 250);
    return () => window.clearInterval(timer);
  }, [isTicking]);
  return (
    <div style={frame(900)} data-lab-demo="dragging">
      <SegmentedChoice
        aria-label="Drag mode"
        size="sm"
        sizing="content"
        options={[
          { id: 'move', label: 'Move and end' },
          { id: 'resize', label: 'Start and end' },
        ]}
        value={dragMode}
        onChange={(value) => {
          if (value === 'move' || value === 'resize') setDragMode(value);
        }}
      />
      <Checkbox isSelected={isDeclining} onChange={setDeclining}>
        Decline changes
      </Checkbox>
      <Checkbox isSelected={isTicking} onChange={setTicking}>
        Re-render with copied events
      </Checkbox>
      <CalendarView
        eventDragMode={dragMode}
        events={isTicking ? items.map((item) => ({ ...item })) : items}
        timeZone="America/New_York"
        getNow={getNow}
        defaultDate="2026-11-02"
        defaultView="week"
        canChangeEvent={(event, change) => !(event.id === 'fixed' && change === 'resize')}
        onEventAction={(key) => setLog(`Opened ${String(key)}`)}
        onEventChange={(next, previous) => {
          const when = `${next.title}: ${next.start} to ${next.end ?? next.start}`;
          if (isDeclining) {
            setLog(`Declined ${when}`);
            return;
          }
          setItems((current) => current.map((item) => (item.id === previous.id ? next : item)));
          setLog(when);
        }}
      />
      <output data-lab-output>{log}</output>
    </div>
  );
}

const holidays = new Set(['2026-03-17', '2026-04-03']);

function renderWorkload(day: CalendarViewDay) {
  if (holidays.has(day.date)) {
    return (
      <Badge tone="success" size="sm">
        Holiday
      </Badge>
    );
  }
  return day.events.length >= 3 ? `${day.events.length} events` : null;
}

const states = {
  events: { events, maxEvents: 3 },
  crowded: { events: crowded, maxEvents: 3 },
  empty: { events: [], maxEvents: 3 },
} as const;

// New York changes its clocks in the weeks of 8 March (forward at 2 AM) and 1 November 2026 (back at 2 AM).
const clockChanges: CalendarViewEvent[] = [
  { id: 'spring-noon', title: 'Noon call', start: '2026-03-08T12:00', end: '2026-03-08T13:00' },
  { id: 'spring-day', title: 'Open day', start: '2026-03-08T00:00', end: '2026-03-09T00:00' },
  { id: 'spring-gap', title: 'Night shift', start: '2026-03-08T01:30', end: '2026-03-08T03:30' },
  { id: 'spring-next', title: 'Noon call', start: '2026-03-09T12:00', end: '2026-03-09T13:00' },
  { id: 'fall-noon', title: 'Noon call', start: '2026-11-01T12:00', end: '2026-11-01T13:00' },
  {
    id: 'fall-first',
    title: 'First pass',
    start: '2026-11-01T01:30-04:00',
    end: '2026-11-01T01:45-04:00',
  },
  {
    id: 'fall-between',
    title: 'Between passes',
    start: '2026-11-01T01:50-04:00',
    end: '2026-11-01T01:55-04:00',
  },
  {
    id: 'fall-second',
    title: 'Second pass',
    start: '2026-11-01T01:30-05:00',
    end: '2026-11-01T01:45-05:00',
  },
  {
    id: 'fall-handover',
    title: 'Handover',
    start: '2026-11-01T01:30-04:00',
    end: '2026-11-01T01:30-05:00',
  },
  { id: 'fall-next', title: 'Noon call', start: '2026-11-02T12:00', end: '2026-11-02T13:00' },
];

const shortEvents: CalendarViewEvent[] = [
  { id: 'short-5', title: 'Five', start: '2026-03-02T09:00', end: '2026-03-02T09:05' },
  { id: 'short-10', title: 'Ten', start: '2026-03-02T09:05', end: '2026-03-02T09:15' },
  { id: 'short-15', title: 'Fifteen', start: '2026-03-02T09:15', end: '2026-03-02T09:30' },
  { id: 'first', title: 'First', start: '2026-03-03T09:00', end: '2026-03-03T09:10' },
  { id: 'second', title: 'Second', start: '2026-03-03T09:10', end: '2026-03-03T09:20' },
  { id: 'third', title: 'Third', start: '2026-03-03T09:20', end: '2026-03-03T09:30' },
  { id: 'check-in', title: 'Check-in', start: '2026-03-04T10:00', end: '2026-03-04T10:15' },
  { id: 'workshop', title: 'Workshop', start: '2026-03-04T10:00', end: '2026-03-04T11:00' },
  { id: 'deadline', title: 'Deadline', start: '2026-03-05T12:00', end: '2026-03-05T12:00' },
  { id: 'late', title: 'Last call', start: '2026-03-06T23:50', end: '2026-03-07T00:00' },
];

// A host ruler twice the reference height, where 15 minutes is as tall as the reference's 30.
const tallRuler = `[data-lab-demo='short-tall'] .ui-calendar-view[data-view='week'] .ui-calendar-view__week {
  grid-template-rows: auto auto 1920px;
}`;

/** Short events in a week, drawn at least `minEventMinutes` tall; the last press shows its key. */
function ShortEvents({ minEventMinutes, demo }: { minEventMinutes?: number; demo: string }) {
  const [opened, setOpened] = useState('No event opened');
  return (
    <div style={frame(900)} data-lab-demo={demo}>
      <CalendarView
        events={shortEvents}
        timeZone="UTC"
        getNow={getNow}
        defaultDate="2026-03-02"
        defaultView="week"
        views={['week']}
        minEventMinutes={minEventMinutes}
        onEventAction={(key) => setOpened(`Opened ${String(key)}`)}
      />
      <output data-lab-output>{opened}</output>
    </div>
  );
}

function InteractiveCalendar() {
  const [date, setDate] = useState('2026-03-18');
  const [view, setView] = useState<CalendarViewMode>('month');
  const [opened, setOpened] = useState('No event opened');
  const [isMonday, setMonday] = useState(false);
  return (
    <div style={frame(900)} data-lab-demo="interactive">
      <Checkbox isSelected={isMonday} onChange={setMonday}>
        Weeks start on Monday
      </Checkbox>
      <CalendarView
        firstDayOfWeek={isMonday ? 'mon' : undefined}
        events={crowded}
        timeZone="UTC"
        getNow={getNow}
        date={date}
        onDateChange={setDate}
        view={view}
        onViewChange={setView}
        onEventAction={(key) => setOpened(`Opened ${String(key)}`)}
        renderDay={renderWorkload}
      />
      <output data-lab-output>{`${date}, ${view}. ${opened}`}</output>
    </div>
  );
}

const shelfDay: CalendarViewEvent[] = [
  { id: 'inventory', title: 'Inventory count', start: '2026-03-20' },
];

/**
 * All-day events that change a second after a button press, so the reader can focus an event
 * first: one added before it, or one renamed so that it sorts into a later lane.
 */
function LiveLanes() {
  const [items, setItems] = useState(shelfDay);
  const [view, setView] = useState<CalendarViewMode>('month');
  const [opened, setOpened] = useState('No event opened');
  const later = (change: (current: CalendarViewEvent[]) => CalendarViewEvent[]) =>
    window.setTimeout(() => setItems(change), 1000);
  return (
    <div style={frame(900)} data-lab-demo="live-lanes">
      <p>
        <Button
          size="sm"
          onPress={() =>
            later((current) => [
              ...current,
              { id: 'prep', title: 'Audit prep', start: '2026-03-20' },
            ])
          }
        >
          Add an earlier event in a second
        </Button>{' '}
        <Button
          size="sm"
          onPress={() =>
            later((current) =>
              current.map((item) => (item.id === 'prep' ? { ...item, title: 'Wrap-up' } : item)),
            )
          }
        >
          Rename Audit prep in a second
        </Button>
      </p>
      <CalendarView
        events={items}
        timeZone="UTC"
        getNow={getNow}
        defaultDate="2026-03-20"
        view={view}
        onViewChange={setView}
        onEventAction={(key) => setOpened(`Opened ${String(key)}`)}
      />
      <output data-lab-output>{opened}</output>
    </div>
  );
}

const viewModes = ['month', 'week', 'day', 'agenda'] as const;

/** An uncontrolled calendar whose allowed views the host changes (UIC-CALENDAR-VIEW-1.3). */
function AllowedViews() {
  const [allowed, setAllowed] = useState<readonly CalendarViewMode[]>(['week']);
  const toggle = (mode: CalendarViewMode, isAllowed: boolean) =>
    setAllowed((current) =>
      viewModes.filter((entry) => (entry === mode ? isAllowed : current.includes(entry))),
    );
  return (
    <div data-lab-case="allowed-views">
      {viewModes.map((mode) => (
        <Checkbox
          key={mode}
          isSelected={allowed.includes(mode)}
          onChange={(on) => toggle(mode, on)}
        >
          {`Allow ${mode}`}
        </Checkbox>
      ))}
      <div style={frame(720)}>
        <CalendarView
          events={events}
          views={allowed}
          timeZone="UTC"
          getNow={getNow}
          defaultDate="2026-03-18"
        />
      </div>
    </div>
  );
}

// A day and an agenda week: an all-day event, a trip across the week, overlapping meetings, a
// read-only all-day review and a night event into the next day.
const planner: CalendarViewEvent[] = [
  ...events,
  { id: 'standup', title: 'Standup', start: '2026-03-18T09:00', end: '2026-03-18T09:15' },
  { id: 'locked', title: 'Board review (locked)', start: '2026-03-18', isReadOnly: true },
];

/**
 * The day and agenda views of one editable calendar, from a host that applies every change: the
 * view and focused day are the host's, so switching views keeps the day.
 */
function DayAndAgenda() {
  const [items, setItems] = useState(planner);
  const [view, setView] = useState<CalendarViewMode>('day');
  const [date, setDate] = useState('2026-03-18');
  const [showsEmptyDays, setShowsEmptyDays] = useState(false);
  const [agendaRange, setAgendaRange] = useState<'week' | 'month'>('week');
  const [isNarrow, setNarrow] = useState(false);
  const [log, setLog] = useState('No event opened');
  return (
    <div data-lab-demo="day-agenda">
      <SegmentedChoice
        aria-label="Agenda range"
        size="sm"
        sizing="content"
        options={[
          { id: 'week', label: 'One week' },
          { id: 'month', label: 'One month' },
        ]}
        value={agendaRange}
        onChange={(value) => {
          if (value === 'week' || value === 'month') setAgendaRange(value);
        }}
      />{' '}
      <Checkbox isSelected={showsEmptyDays} onChange={setShowsEmptyDays}>
        List empty days in the agenda
      </Checkbox>{' '}
      <Checkbox isSelected={isNarrow} onChange={setNarrow}>
        Narrow host (320px)
      </Checkbox>
      <div style={frame(isNarrow ? 320 : 900)}>
        <CalendarView
          events={items}
          timeZone="UTC"
          getNow={getNow}
          date={date}
          onDateChange={setDate}
          view={view}
          onViewChange={setView}
          agendaRange={agendaRange}
          agendaEmptyDays={showsEmptyDays ? 'show' : 'hide'}
          emptyState={`Nothing planned this ${agendaRange}. Pick another or add an event.`}
          renderDay={renderWorkload}
          onEventAction={(key) => setLog(`Opened ${String(key)}`)}
          onEventChange={(next, previous) => {
            setItems((current) => current.map((item) => (item.id === previous.id ? next : item)));
            setLog(`Saved ${next.title}: ${next.start} to ${next.end ?? next.start}`);
          }}
        />
      </div>
      <output data-lab-output>{`${date}, ${view}. ${log}`}</output>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="States"
      description="The month, week, day and agenda views with events, with a crowded day and empty; the empty agenda says No events. Week events sit at their wall-clock times under the hour labels and clip at midnight when they continue into another day. The crowded cases include distinct numeric and text event keys with the same spelling. The clock is fixed at 18 March 2026, 10:30 UTC."
    >
      <StateMatrix
        axes={{
          state: namesOf(states),
          view: viewModes,
        }}
        render={({ state, view }) => (
          <div style={frame(620)}>
            <CalendarView
              events={states[state].events}
              maxEvents={states[state].maxEvents}
              timeZone="UTC"
              getNow={getNow}
              defaultDate="2026-03-18"
              defaultView={view}
              views={[view]}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Navigation and events"
      description="Move by month or week, back to today and between views; arrow keys, Home, End, PageUp and PageDown move between days. Press an event to open it, or +n more to list a crowded day. Each day shows its workload or a holiday."
    >
      <InteractiveCalendar />
    </LabSection>
    <LabSection
      title="Event menus and host actions"
      description="Click an event (or focus it and press Enter) to report its action to the host. Right-click an event, long-press it, or focus it and press Shift+F10 (or the Context Menu key) for its menu: Edit reports a host request, Duplicate and Delete are the host's own entries. Release 2.4 is locked: a click only reports it, and its menu has no Edit. Events behind +n more on 18 March have the same menu. Open Design review's menu, then remove it with the button: the menu closes and focus goes to its day."
    >
      <EditableCalendar />
    </LabSection>
    <LabSection
      title="Event menu icons"
      description="Right-click an event or press Shift+F10 on it. Edit has no icon by default; here the host gives it one, Duplicate and Delete bring their own and Share has none, every label in line. Edit reports the action to the host."
    >
      <IconMenuCalendar />
    </LabSection>
    <LabSection
      title="Moving and resizing"
      description="Pick a drag mode; no handle is drawn. Move and end: drag an event to move it, keeping its length, and drag its end edge (the right edge of a bar, the bottom of a block) to change its end. Start and end: drag its start edge or its end edge to change that end alone; the event itself does not move. Dragging, by the event or either edge, fades the event where it stands and shows a dashed preview where it would land, timed events snap to 15 minutes, and a click without dragging reports the host action. With the keyboard, focus an event (Move and end) or Tab to an edge and use the arrow keys: Left and Right a day, Up and Down 15 minutes on the time grid or a week on a bar. Arrows with Shift, Control, Alt or Meta are left to the browser and change nothing. While held, the preview sits at the left of its day or on the first row of bars, over the others, which keep their places; the events are packed as usual once it is released. Escape or a cancelled pointer abandons a drag, and with Decline changes the host keeps each event as it was. Re-render with copied events re-renders the host four times a second with fresh copies of its events, and a drag carries on. Wednesday is crowded with blocks side by side and two rows of bars. Move First round down one 15-minute step on 1 November: its end reads 1:00 AM EST after its 1:45 AM EDT start, and its output includes the offset on the end. Night shift crosses midnight and the clocks going back on 1 November; Offsite is a multi-day bar changed as one event; Fixed-length review only moves; Locked audit is read-only."
    >
      <DraggableCalendar />
    </LabSection>
    <LabSection
      title="Day and agenda"
      description="The day view is the week's time grid for one day: all-day bars above, overlapping Team lunch and Design review side by side, every event press, menu, host action, drag and keyboard step as in the week. Previous and Next move a day; PageUp and PageDown on the day move a day too. Switch to Agenda: the focused day's week is listed by day under headings, all-day events first (All day), Trip to Lisbon on each of its days, then by start. Agenda month lists the whole month by day instead, and Previous and Next then move a month. Agenda events open, take menus and host actions, but do not drag. Board review is read-only. List empty days to show the week's quiet days under their headings; move to an empty week (Next twice from 18 March) for the host's empty state. Narrow host shows the agenda's times above titles at 320px. The view and the focused day survive every switch."
    >
      <DayAndAgenda />
    </LabSection>
    <LabSection
      title="Allowed views"
      description="Starts with only the week allowed, so it opens on the week. Allow the month and switch to it, then disallow the month: the calendar moves to the week, and returns to the month once it is allowed again. With no box ticked every view is allowed."
    >
      <AllowedViews />
    </LabSection>
    <LabSection
      title="Events that change while focused"
      description="Focus an event after pressing a button: a second later an event is added before it, or the added event is renamed so it sorts after the other. The focused event keeps its button and focus, and Enter opens it, not the event now in its lane."
    >
      <LiveLanes />
    </LabSection>
    <LabSection
      title="Short events"
      description="Consecutive 5, 10 and 15 minute events, 10 minute events back to back, a short event inside a longer one, a deadline with no duration and a last call before midnight. Each is drawn at least 30 minutes of the ruler tall, and events whose drawn areas overlap sit side by side, so every event can be read and pressed on its own. The second calendar sizes its ruler twice as tall and draws events at least 15 minutes tall."
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <ShortEvents demo="short-default" />
        <style>{tallRuler}</style>
        <ShortEvents demo="short-tall" minEventMinutes={15} />
      </div>
    </LabSection>
    <LabSection
      title="Clock changes"
      description="Weeks in New York when the clocks go forward (8 March) and back (1 November). The day and agenda views show the same days. Events sit under their wall-clock hour labels. The skipped 2 AM hour stays empty and Night shift spans it. Open day is still a bar even though it lasts only 23 hours. Both passes of the repeated 1 AM hour share its place side by side and name their offsets (EDT, EST). Handover starts at 1:30 EDT and ends at 1:30 EST, keeping its one elapsed hour on the grid."
    >
      <div style={{ display: 'grid', gap: 16 }}>
        {(['2026-03-08', '2026-11-01'] as const).map((date) => (
          <div key={date} style={frame(900)} data-lab-demo={`clock-change-${date}`}>
            <CalendarView
              events={clockChanges}
              timeZone="America/New_York"
              getNow={getNow}
              defaultDate={date}
              defaultView="week"
              views={['week', 'day', 'agenda']}
            />
          </div>
        ))}
      </div>
    </LabSection>
    <LabSection
      title="Ends of the calendar"
      description="Days outside the supported range, 2 January 0001 and 31 December 9999, show the first supported month (January of year 2) and the last supported week (ending in 9998, with its last days in 9999). Moving past either end keeps the first or last supported day focused."
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={frame(620)} data-lab-demo="range-start">
          <CalendarView events={[]} timeZone="UTC" getNow={getNow} defaultDate="0001-01-02" />
        </div>
        <div style={frame(620)} data-lab-demo="range-end">
          <CalendarView
            events={[]}
            timeZone="UTC"
            getNow={getNow}
            defaultDate="9999-12-31"
            defaultView="week"
          />
        </div>
      </div>
    </LabSection>
    <LabSection
      title="Week starting Monday"
      description="A French locale and strings: the week starts on Monday, and days, months, times and controls read in French."
    >
      <div style={frame(900)} data-lab-demo="locale" lang="fr">
        <UiProvider locale="fr-FR" translation={fr}>
          <CalendarView
            events={events}
            timeZone="UTC"
            getNow={getNow}
            defaultDate="2026-03-18"
            defaultView="week"
          />
        </UiProvider>
      </div>
    </LabSection>
    <LabSection
      title="Right to left"
      description="An Arabic locale, right to left: the days run from the right, the chevrons mirror, and the overlapping Team lunch and Design review on 18 March pack from the right edge. The agenda below lists the same week with its times on the right."
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={frame(900)} data-lab-demo="rtl" dir="rtl">
          <UiProvider locale="ar-EG">
            <CalendarView
              events={events}
              timeZone="UTC"
              getNow={getNow}
              defaultDate="2026-03-18"
              defaultView="week"
            />
          </UiProvider>
        </div>
        <div style={frame(900)} data-lab-demo="rtl-agenda" dir="rtl">
          <UiProvider locale="ar-EG">
            <CalendarView
              events={events}
              timeZone="UTC"
              getNow={getNow}
              defaultDate="2026-03-18"
              defaultView="agenda"
            />
          </UiProvider>
        </div>
      </div>
    </LabSection>
    <LabSection
      title="Persian calendar"
      description="The Persian locale counts months in its own calendar: the page for 18 March 2026 is Esfand 1404, from 20 February to 20 March, and Next turns to Farvardin 1405."
    >
      <div style={frame(900)} data-lab-demo="persian" dir="rtl">
        <UiProvider locale="fa-IR">
          <CalendarView events={events} timeZone="UTC" getNow={getNow} defaultDate="2026-03-18" />
        </UiProvider>
      </div>
    </LabSection>
  </>,
);
