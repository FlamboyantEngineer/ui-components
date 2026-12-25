# Timeline

`Timeline` is a Gantt-style view of rows over time, for plans, schedules and roadmaps: each row holds bars (a first and a last day, with optional progress) and milestones (one day), dependencies join items with connectors, and a marker shows today. The time scale zooms between days, weeks, months and quarters; rows can be grouped and collapsed; items move and resize by pointer and keyboard, and the owner applies each change. A table view lists the same items. Positions come from the time scale ([SCALES.md](SCALES.md)) and are set as functional inline styles.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-TIMELINE-1 - Chart

### UIC-TIMELINE-1.1 - Parts

`Timeline` shall render a `ui-timeline` root publishing `data-scale` and `data-view`. In the chart view (the default) the root holds a `ui-timeline__viewport` (the scroll container) around a `ui-timeline__canvas` whose layout tracks are set inline (`grid-template-columns: auto <chart width>px`), holding in order the `ui-timeline__corner`, the `ui-timeline__header` time scale, the `ui-timeline__list` of row names and the `ui-timeline__body` of rows, which is as wide as the scale and `rowHeight` (36 pixels by default) times the visible rows tall. `rowHeight` is a number of pixels, since the component places items and connectors by it, so a host whose type scales with the reader's font size scales it too; the reference stylesheet centres each bar in its row. The stylesheet lays the canvas out as a two-column grid and gives the viewport its overflow and size.

Implementation: `src/components/timeline/timeline.tsx`, `src/components/timeline/timeline-chart.tsx`, `labs/reference/timeline.css`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.2 - Range

The chart shall show the days of `range` (`{ start, end }`, both `YYYY-MM-DD` and included). Without a readable range (or one that ends before it starts) it shows the items' first to last day (today when there are no items; before the clock may be read, the chart is left out and the root is busy until it can), widened to whole units of the scale and one more unit on each side. An axis taken from the items spans at most 2,000 units of the scale (days, weeks, months or quarters), since each is a header cell and a gridline: when the items' days lie further apart, as with a placeholder date such as `0002-01-01` or `9998-12-31`, it starts at the stretch of that length in which the most items start (the latest on a tie) and ends with their last day or the stretch, and items reaching past it are cut as below. A readable `range` is drawn as given. The items' dates are sorted only when they lie that far apart. The range comes from the items as given, so it does not shift while a drag is in progress. The chart shall draw only items with a day in the range (by their days as given, so an item dragged past an end stays until released): an item wholly before or after it is left out of the chart, its tab order and its connectors, so focus can never scroll the clipped body away from the header, and a bar that crosses an end is cut at it. The table view lists every item. The chart supports the days from `0002-01-01` to `9998-12-31`, a year inside each end of the ISO 8601 calendar, so the units around a supported day and the day after it are real dates: a range or an item day outside it is not readable (such an item is left out), and the last supported day is drawn a full day wide.

Implementation: `src/components/timeline/timeline-geometry.ts`, `src/components/timeline/timeline-layout.ts`, `src/utils/planning-dates.ts`, `src/utils/time-scale.ts`, `src/utils/find-densest-span.ts`
Verification: `src/components/timeline/timeline-geometry.test.ts`, `src/components/timeline/timeline-planning-range.test.ts`, `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`, `src/utils/find-densest-span.test.ts`

### UIC-TIMELINE-1.3 - Time scale and zoom

`scale` shall set the zoom level and the pixels per day: `day` (32), `week` (16, the default), `month` (4) and `quarter` (1.5). Weeks (the `week` scale's columns, its keyboard steps and the range padded around the items) start on `firstDayOfWeek` (`sun` to `sat`) when given, else on the locale's first day of the week. The scale maps days with a UTC time scale from the range's first day to the day after its last. The header, pinned to the top of the viewport, holds two `ui-timeline__scale-row` rows, publishing `data-tier` (`major` above, `minor` below) and `data-unit`: months over days or weeks, and years over months or quarters. Each row holds a `ui-timeline__scale-cell` per unit, positioned at the unit's first day (or the range's) and as wide as the unit's days in the range, labelled for the locale: the month and year or the year above; the day of the month, the week's first day (`Mar 2`), the short month or the provider's `timelineQuarter` string (`Q2`) below. Months, days and years are named in the locale's language and in the locale's own calendar, or in the Gregorian calendar where that calendar has other months ([UIC-PERIOD-FIELD-1.1](PERIOD-FIELD.md#uic-period-field-11---value)), so `fa-IR` names the month that starts on 1 March as March, not Esfand. The body draws a `ui-timeline__gridline` at the start of each unit of the lower row, with `data-major` where a unit of the upper row also starts.

The header and gridlines shall share one set of scale cells. Their positions and labels are reused while the resolved endpoints, scale and locale stay the same, including when selection changes, groups expand, or a drag shows its draft.

Implementation: `src/components/timeline/timeline-geometry.ts`, `src/components/timeline/timeline-header.tsx`, `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/use-timeline-chart.ts`
Verification: `src/components/timeline/timeline-geometry.test.ts`, `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.4 - Rows and groups

`rows` shall list the rows top to bottom; a row with `children` is a group. Deeply nested groups shall keep their order and depth without relying on recursive calls. The row list, pinned to the start of the viewport, holds a `ui-timeline__row-label` per visible row, `rowHeight` tall, with its depth from 1 as `--ui-timeline-level`, `data-group` on groups and `data-expanded` on expanded groups. Each label holds an [Expand Toggle](EXPAND-TOGGLE.md) in the `ui-timeline__toggle` slot, named by the row and toggling a group (an empty box on other rows, so names align), and the `ui-timeline__row-name`. The body holds a `ui-timeline__row` per visible row, `rowHeight` tall, holding the row's items. Collapsing a group hides its descendant rows and their items and connectors. Numeric and text row or item IDs with the same spelling shall remain distinct when reordered. The expanded groups follow the shared expansion props (`expandedKeys`, `defaultExpandedKeys`, `onExpandedChange`); every group starts expanded by default, including a group that arrives after mounting (rows loaded later), while the groups the reader collapsed stay collapsed.

Implementation: `src/components/timeline/timeline-rows.ts`, `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/timeline.tsx`
Verification: `src/components/timeline/timeline-rows.test.ts`, `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.5 - Bars

An item (`{ id, rowId, label, start, end, kind, progress, tone, isReadOnly }`) shall render in its row as a `ui-timeline__item` publishing `data-kind` and `data-tone` (`neutral` by default). A bar (`kind` `bar`, the default) is positioned from the start of its first day to the end of its last (`end`, included; a missing `end` or one before `start` makes a one-day bar) with inline `left` and `width`, and shows its `label` in a `ui-timeline__item-label`. With a finite `progress` (0 to 1, clamped) it holds a `ui-timeline__progress` whose inline width is that share of the bar; a missing or non-finite `progress` (`NaN`, either infinity) is none. The chart, its description and the table view read progress through one rule. An item whose row is not in `rows`, or whose `start` is not a date, is not drawn. The stylesheet centres items vertically in their row.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline-geometry.ts`, `src/components/timeline/timeline-layout.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `src/components/timeline/timeline-geometry.test.ts`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.6 - Milestones

An item with `kind` `milestone` shall mark the middle of its `start` day with an inline `left` and no width, which the stylesheet draws as a diamond centred there with its label beside it; it has no progress. The label stands after the diamond; where the range ends before the label would, and there is room before the diamond, its `ui-timeline__item-label` publishes `data-side` `start` and the stylesheet draws it before the diamond.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline-item-label.tsx`, `src/components/timeline/timeline-geometry.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `src/components/timeline/timeline-geometry.test.ts`

### UIC-TIMELINE-1.7 - Dependencies

`dependencies` (`{ from, to }`, finish to start) shall be drawn in a `ui-timeline__connectors` SVG layer behind the items, as wide and tall as the body, with one `ui-timeline__connector` path per dependency whose items are both visible: from the end of `from` (a milestone's centre) at the middle of its row, out and along to the start of `to`, ending in an arrow head. Each item's validated dates shall be reused across its placement and all dependency descriptions. When `to` starts less than 16 pixels after `from` ends, the path steps back along the boundary of the target's row. A dependency is in conflict, `data-conflict` on its connector and on the following item, when the following item starts before the day the item it follows ends.
Connector identities shall preserve each endpoint's key type and delimiters.
Implementation: `src/components/timeline/timeline-geometry.ts`, `src/components/timeline/timeline-layout.ts`, `src/components/timeline/timeline-chart.tsx`
Verification: `src/components/timeline/timeline-geometry.test.ts`, `src/components/timeline/timeline-layout.test.ts`, `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.8 - Today marker

When today falls in the range (the day that `getNow`, the provider's clock by default, gives in `timeZone`, the provider's time zone by default, else the browser's; unknown on a server and while hydrating, so no marker draws there), the body shall draw a `ui-timeline__today` marker at the middle of that day, spanning the body's height.

Implementation: `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/timeline.tsx`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.9 - Scrolling with a pinned scale and row list

The header and the corner shall stick to the top of the viewport, and the row list and the corner to its start, with inline sticky positions and layering (corner above header above list, body below them), so the scale stays in view while the rows scroll down and the row names stay in view while the chart scrolls sideways.

Implementation: `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/timeline-header.tsx`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.10 - Hooks and caller attributes

`Timeline` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref`, `aria-describedby` and caller `data-*` attributes to its root; caller attributes never replace a hook attribute.

Implementation: `src/components/timeline/timeline.tsx`, `src/components/timeline/timeline-hooks.ts`
Verification: `src/components/timeline/timeline.test.tsx`

### UIC-TIMELINE-1.11 - Reading direction

The time axis shall follow the provider locale's reading direction: right to left, time runs from the right edge to the left, with the row list and the corner pinned to the right. Bars, milestones, gridlines, scale cells and the today marker are offset from the axis's start edge (`right` right to left, `left` otherwise), dependency connectors are mirrored onto the flipped axis, and a bar's `start` handle sits at its right edge. The keys and the pointer follow the axis (UIC-TIMELINE-2.1, UIC-TIMELINE-2.2).

Implementation: `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/timeline-header.tsx`, `src/components/timeline/timeline-item.tsx`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.12 - Assignees and links

An item's `assignees` (people with an `id` and an [Avatar](AVATAR.md) identity) shall draw on it as a decorative extra-small stacked [Avatar Group](AVATAR-GROUP.md) of at most two avatars and a count, in a `ui-timeline__assignees` slot after the label, and its description names them with the provider string `timelineAssignedTo`; an item without assignees draws no slot and its description says nothing of them. The reference sheet sets a bar's assignees at its end, the label giving way to them, and a milestone's before its diamond. An item's `href` is the address of its own page or card: the table view links its name there ; the chart item stays a button that selects, moves and resizes, and the host can list a link entry (a `MenuEntry` with `href`) in its menu (UIC-TIMELINE-2.5). Links are real links, navigated through the provider's router, so modifier clicks and the keyboard behave as for any link. Moves and resizes keep an item's assignees and address.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline-table.tsx`, `src/components/timeline/timeline-geometry.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.13 - Row properties

`rowColumns` shall show properties beside each row's name in the chart's row list, in the order given: the built-in `duration` (`timelineDurationColumn`) and `dependencies` (`timelineDependenciesColumn`), or host columns with an `id`, a `header` and `renderValue({ row, items, isGroup })`, where `items` are the row's own items (not its children's). Without it (the default) the row list shows the names alone. Each value renders in a `ui-timeline__row-value` slot (`data-column` the built-in's name or the host id) after the name, prefixed by its heading in visually hidden text; the headings render once, hidden from assistive technology, in a `ui-timeline__row-headings` slot in the corner (`ui-timeline__row-heading` each), and the corner and the list publish `data-columns`. A built-in value reads a row's items: with one item, its length in days counting both ends (`timelineDuration`, which names a milestone) or its predecessors' names (`timelineNone` without any); with several, their count (`timelineItemCount`) rather than an aggregate; with none, as for a group without its own items, an empty cell. A host value of `null` or `undefined` is an empty cell. Values follow the items, so a move or a resize updates them. The reference sheet widens the row list for the columns, gives each value and heading the same fixed width at the end of its row so they line up with the rows and the chart, in either reading direction, and lets a long name give way with an ellipsis.

Implementation: `src/components/timeline/timeline-row-columns.tsx`, `src/components/timeline/timeline-chart.tsx`, `src/components/timeline/timeline.tsx`
Verification: `src/components/timeline/timeline-row-columns.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-1.14 - Long timelines draw in chunks

A chart of more than 100 visible rows shall draw its rows in chunks of 50, past the [automatic virtualization](TABLE.md#uic-table-73---virtualization) threshold: each chunk within a viewport of the view (of the `ui-timeline__viewport` when it scrolls, or the page) draws its row labels and its rows of items, and every other chunk stands in, in the row list and in the body, as one `ui-timeline__window` as tall as its rows (`rowHeight` times their number, set inline; the stylesheet clips its text), holding a line per row: the row's name in the list, and its items' labels in the body. So the row names and item labels stay in the document for find in page and assistive technology, the body keeps its height, and the gridlines, the today marker and the dependency connectors are drawn whole, while a long timeline mounts a few chunks. A first render, on a server too, draws the first chunk; once mounted, chunks draw as the reader scrolls and stand in again once left, unless they hold focus or an end of the selection. A row keeps its elements when collapsing or expanding a group moves it between drawn chunks. A focused row keeps its elements and focus even when its new position is in a chunk that otherwise stands in as text. Where `IntersectionObserver` is missing every chunk draws. A chart of 100 rows or fewer draws every row.

Implementation: `src/components/timeline/timeline-chunks.tsx`, `src/components/timeline/timeline-body.tsx`, `src/components/timeline/timeline-chart.tsx`, `src/utils/use-chunk-window.ts`
Verification: `src/components/timeline/timeline-chunks.test.tsx`, `e2e/timeline.spec.ts`

## UIC-TIMELINE-2 - Editing and selection

### UIC-TIMELINE-2.1 - Pointer moves and resizes

With `onItemChange`, a primary-button pointer drag on an item that is not `isReadOnly`, and that `canChangeItem` lets move (UIC-TIMELINE-2.3), shall capture the pointer and, once the pointer has travelled 3 pixels from the press, move the item by whole days (the pointer's travel, and the distance the chart scrolls under it meanwhile, also while it rests, divided by the pixels per day, rounded, toward the later end of the axis, which is the left right to left); a drag that starts on a bar's `ui-timeline__handle` (`data-edge` `start` or `end`, drawn only on bars that may be resized) moves that end instead, never past the other, and no drag goes past the ends of the supported range (UIC-TIMELINE-1.2). With a readable `range`, a drag also stops where the item would keep no day in it, so a dragged item never leaves the chart. A press that travels less than 3 pixels is not a drag and never changes the item's days, at any scale (at `quarter`, a pixel is most of a day); it stays a press that selects. The item shows the days as it goes and publishes `data-dragging` while dragging; releasing the pointer calls `onItemChange(next, previous)` once when the days changed, with the whole item carrying its new `start` and `end` and the item as it was (a milestone's `next` has no `end`), and a cancelled drag drops them. Escape during a drag abandons it the same way, wherever focus is, and reaches nothing else, so a dialog around the timeline stays open; the next Escape is the dialog's ([UIC-DRAG-INTERACTIONS-1.7](DRAG-INTERACTIONS.md#uic-drag-interactions-17---escape)). Making the item read-only or removing `onItemChange` during a drag shall release capture, clear the draft and dragging state, and report no change. Re-enabling editing requires a new press. An item that leaves the chart during a drag (a switch to the table view, a collapsed group, a removed item) shall likewise discard its draft and report no change, so the chart shows the source dates again and the next pointer or keyboard edit starts from them. A drag belongs to its item's source days and kind and to the pixels per day, direction and explicit range it started with: when the host gives the item other days or another kind, or the scale, direction or explicit range changes, the drag shall be given up the same way, so its draft never overwrites newer days or uses the old bounds. Equal endpoints of an explicit range, an equal copy of the item, or a change to other items keep the drag. The owner applies the change to `items`. A press that travels 3 pixels or more does not select; a drag that is cancelled or loses capture leaves the next keyboard press on the item to select as usual. Under an ancestor's axis-aligned `transform: scale()`, pointer travel counts days in the chart's own layout pixels, so a dragged bar or edge stays under the pointer; rotated or skewed ancestors are not supported.

An attempted move or resize held at the calendar boundary or the opposite handle reports no edit if both dates are still the original ones. A drag that returns to its original dates also reports no edit.

The items' dates shall be read once per `items` and laid out once per axis, visible rows and dependencies. A drag step lays out again only the dragged item, its row and the connectors and predecessors that touch it, and a drag step, a selection toggle or a keyboard edit shall render again only the items whose placement, dependencies, selection or editability changed (and the row labels whose values changed), so the cost of a step does not grow with the number of items. The same holds when the host commits a change: an item object passed again in a new `items` keeps its read dates and its placed object while its row and edges stay, and the dependencies' predecessors keep theirs while they say the same, so replacing one item renders again only that item (and the row labels whose values changed).

Implementation: `src/components/timeline/use-timeline-drag.ts`, `src/components/timeline/timeline-geometry.ts`, `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline-layout.ts`, `src/components/timeline/use-timeline-chart.ts`, `src/utils/element-scale.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `src/components/timeline/timeline-renders.test.tsx`, `src/components/timeline/timeline-geometry.test.ts`, `src/components/timeline/timeline-layout.test.ts`, `src/components/timeline/timeline-planning-range.test.ts`, `e2e/timeline.spec.ts`, `src/utils/element-scale.test.ts`

### UIC-TIMELINE-2.2 - Keyboard moves and resizes

With `onItemChange`, Left and Right Arrow on a focused movable item shall move it one unit of the scale (a day, a week, a month or a quarter) back or forward, mirrored right to left so the arrow points the way the item moves on the axis, keeping a bar's length in days, and Shift with Left and Right Arrow shall move a bar's last day by one unit, never before its first; each key calls `onItemChange(next, previous)` as a drag does. Plain arrows edit only an item that may move, and Shift with arrows only a bar that may be resized (UIC-TIMELINE-2.3). Shift with arrows does nothing on a milestone, and a key that would take either end past the supported range (UIC-TIMELINE-1.2) does nothing. With a readable `range`, a key that would leave no day of the item in it does nothing either, so the item stays on the chart and keeps focus. Only those keys edit: with Alt, Control or Meta, during an input method composition, or when another handler has already handled the key, the arrows change nothing and are left to the browser and the application.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline-geometry.ts`, `src/utils/time-scale.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `src/components/timeline/timeline-geometry.test.ts`, `src/components/timeline/timeline-planning-range.test.ts`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-2.3 - Fixed items

Without `onItemChange`, and for an item with `isReadOnly`, the item shall not move or resize by pointer or keyboard, draw no handles and publish `data-readonly`. Otherwise `canChangeItem(item, change)` decides, for `move` and for `resize` (a bar only): an item it refuses both is fixed the same way, a bar it refuses `resize` draws no handles and does not resize with Shift and arrows, and an item it refuses `move` does not move by its body or plain arrows. Without it every change is allowed.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline.tsx`
Verification: `src/components/timeline/timeline.test.tsx`

### UIC-TIMELINE-2.4 - Selection

With `selectionMode` `single` or `multiple`, pressing an item (a click, Enter or Space) shall toggle its selection: `single` replaces the selection with the item, or empties it when the item was selected; `multiple` adds or removes the item. Selected items publish `data-selected` and every item has `aria-pressed`. The selection follows the shared selection props (`selectedKeys`, `defaultSelectedKeys`, `onSelectionChange` with a set of item ids; `'all'` selects every item). With `none` (the default) items have no `aria-pressed`. The selection shown, and the one each press starts from, shall be the given or stored keys reconciled with the current items and mode: only keys of current items (typed, so `1` and `'1'` differ), in item order, at most the first of them in `single` mode and none in `none` mode, with `'all'` standing for every current item, including items that arrive later. The chart and the table share that selection. Reconciling reports nothing; the next press reports the reconciled selection with its change, so removed items are never reported. Controlled item selection and row expansion retain the values of one-shot iterators and follow the current contents of reusable key collections on rerender. The reference stylesheet deepens a selected item in its own tone, and the done part of a selected bar further than the rest of it, so its progress still reads; the done part goes no deeper than the label's text color keeps a contrast of 4.5:1 on, in every tone and in both themes (`--ref-tint-text`).

Implementation: `src/components/timeline/timeline.tsx`, `src/components/timeline/timeline-item.tsx`, `labs/reference/timeline.css`, `labs/reference/base.css`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-2.5 - Item menus

`itemMenu` shall give each chart item a context menu of the host's entries: a list for every item, or a function of the item that returns its entries. A secondary click, a long touch, Shift+F10 or the Context Menu key on an item opens its menu, named by the provider string `timelineItemActions` with the item's label, with focus on the first entry; Escape or a choice closes it and returns focus to the item. Choosing an entry calls the entry's own `onAction` and `onItemMenuAction` with its key and the item the menu opened on, by the item's id. An item whose entries are empty keeps the browser's menu. Opening the menu never selects, moves or resizes the item; the host decides which entries a read-only item gets.

Implementation: `src/components/timeline/timeline-item-menu.tsx`, `src/components/timeline/timeline-item.tsx`, `src/components/timeline/timeline.tsx`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-2.6 - Host-owned item editor

Withdrawn as a built-in library form. Hosts compose Dialog, TextField, DateTimeField and NumberField, own the draft and validation, and apply saved edits to their items. `TimelineEditorComposition` demonstrates this composition with shared reference styling.

Implementation: `src/components/timeline/timeline.tsx`, `labs/src/composition-editors.tsx`
Verification: `labs/src/composition-editors.test.tsx`

### UIC-TIMELINE-2.7 - Focus when the host changes the items

When the host's data gives the focused item another row, focus shall stay on the item in its new row. When the focused item goes, focus shall move to the item after it, reading the rows from the top, else to the one before it. Focus elsewhere stays there.

Implementation: `src/components/timeline/use-item-focus.ts`, `src/utils/use-focus-recovery.ts`
Verification: `src/components/timeline/timeline.test.tsx`

## UIC-TIMELINE-3 - Table view

### UIC-TIMELINE-3.1 - Items as a table

With `view` `table`, the root shall hold a library [Table](TABLE.md) in the `ui-timeline__table` slot instead of the chart, named like the timeline, with one row per drawn item in row order and then by first day, and the columns Item (the row header), Row, Start, End (empty for milestones) and Progress (the bar's progress as UIC-TIMELINE-1.5 reads it, as a percentage, empty without one), and, when any item has assignees, Assignees (their avatars as an [Avatar Group](AVATAR-GROUP.md) named by their names, or the provider string `timelineUnassigned`, sorted by the names), headed by the provider's `timelineItemColumn`, `timelineRowColumn`, `timelineStartColumn`, `timelineEndColumn`, `timelineProgressColumn` and `timelineAssigneesColumn` strings, with days written for the locale. An item with an `href` has its name drawn as a [Link](LINK.md) there. Item, Row, Start and End sort. The table shares the timeline's selection mode and selection. The table is downloaded when a timeline first shows this view, so a chart alone does not carry it: until it has loaded, and in a server's markup, the root is empty and busy (`aria-busy`). When the download fails, the slot holds an [Inline Error](INLINE-ERROR.md) with the provider's `actionFailed` string and Retry, which downloads the table again, and the root is no longer busy. The table lists every item, under the [Table](TABLE.md)'s own rule for long tables ([UIC-TABLE-7.3](TABLE.md#uic-table-73---virtualization)).

Implementation: `src/components/timeline/timeline-table.tsx`, `src/components/timeline/timeline-table-view.tsx`, `src/components/timeline/timeline.tsx`, `src/components/timeline/timeline-geometry.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`, `src/utils/use-loaded-module.test.tsx`

### UIC-TIMELINE-3.2 - Stable table inputs

The table view shall hand its `Table` the same `columns` while the provider strings and locale are unchanged, and the same `rows` while the timeline's rows and items are unchanged, so a selection change does not rebuild the table's column layout or cell grid. The table view skips building the chart's range, visible rows, axis, placements and connectors.

Implementation: `src/components/timeline/timeline-table.tsx`, `src/components/timeline/use-timeline-chart.ts`
Verification: `src/components/timeline/timeline-table-identity.test.tsx`, `src/components/timeline/timeline.test.tsx`

## UIC-TIMELINE-4 - Accessibility

### UIC-TIMELINE-4.1 - Named group

The root shall be a `group` named by `aria-label` or `aria-labelledby`, or by the provider's `timeline` string without them. Each body row is a `group` labelled by its row name, so an item is announced with its row.

Implementation: `src/components/timeline/timeline.tsx`, `src/components/timeline/timeline-chart.tsx`, `src/core/strings/timeline.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-4.2 - Items are described buttons

Each item shall be a `<button>` in the tab order, named by its visible `label` (its content, so the name and the visible text agree; the assignees' avatars are hidden from it) and described by a hidden text joining, with `. `, its days (`timelineDates` with the first and last days, or `timelineMilestone` with the day, written as medium dates for the locale), its progress (`timelineProgress` with a percentage), its predecessors' names (`timelineDependsOn`), `timelineConflict` when it is in conflict, its assignees' names (`timelineAssignedTo`), and `timelineKeyboardHint` for what `canChangeItem` ([UIC-TIMELINE-2.3](#uic-timeline-23---fixed-items)) lets the arrow keys do: `move`, `resize` (a bar's end, with Shift) or `both`.

Implementation: `src/components/timeline/timeline-item.tsx`, `src/core/strings/timeline.ts`
Verification: `src/components/timeline/timeline.test.tsx`, `e2e/timeline.spec.ts`

### UIC-TIMELINE-4.3 - Decorative parts

The time scale, gridlines, today marker and connector layer shall be hidden from assistive technology; their meaning reaches it through the item descriptions and the table view.

Implementation: `src/components/timeline/timeline-header.tsx`, `src/components/timeline/timeline-chart.tsx`
Verification: `src/components/timeline/timeline.test.tsx`

## Hooks

| Hook                        | Kind      | Values                                            | Description                                                                |
| --------------------------- | --------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| `ui-timeline`               | root      |                                                   | The root `group`.                                                          |
| `ui-timeline__viewport`     | slot      |                                                   | The chart's scroll container.                                              |
| `ui-timeline__canvas`       | slot      |                                                   | The two-column grid of corner, scale, row list and body.                   |
| `ui-timeline__corner`       | slot      |                                                   | The pinned cell above the row list.                                        |
| `ui-timeline__header`       | slot      |                                                   | The pinned time scale.                                                     |
| `ui-timeline__scale-row`    | slot      |                                                   | A row of the time scale.                                                   |
| `ui-timeline__scale-cell`   | slot      |                                                   | A unit of a scale row, with its label.                                     |
| `ui-timeline__list`         | slot      |                                                   | The pinned column of row names.                                            |
| `ui-timeline__row-label`    | slot      |                                                   | A row's toggle and name.                                                   |
| `ui-timeline__toggle`       | slot      |                                                   | A row's expand toggle, or the empty box of a row with none.                |
| `ui-timeline__row-name`     | slot      |                                                   | A row's name.                                                              |
| `ui-timeline__row-value`    | slot      |                                                   | A row property's value, after the row's name.                              |
| `ui-timeline__row-headings` | slot      |                                                   | The row properties' headings, in the corner.                               |
| `ui-timeline__row-heading`  | slot      |                                                   | A row property's heading.                                                  |
| `ui-timeline__body`         | slot      |                                                   | The rows of items, with guides and connectors.                             |
| `ui-timeline__gridline`     | slot      |                                                   | A line at the start of a unit of the scale.                                |
| `ui-timeline__today`        | slot      |                                                   | The today marker, at the middle of the day.                                |
| `ui-timeline__connectors`   | slot      |                                                   | The SVG layer of dependency connectors.                                    |
| `ui-timeline__connector`    | slot      |                                                   | A dependency's path, with its arrow head.                                  |
| `ui-timeline__row`          | slot      |                                                   | A row of items, a labelled `group`.                                        |
| `ui-timeline__item`         | slot      |                                                   | A bar or milestone `<button>`.                                             |
| `ui-timeline__progress`     | slot      |                                                   | The completed share of a bar.                                              |
| `ui-timeline__item-label`   | slot      |                                                   | An item's visible label.                                                   |
| `ui-timeline__assignees`    | slot      |                                                   | An item's assignees' avatars.                                              |
| `ui-timeline__handle`       | slot      |                                                   | A resize handle at one end of a movable bar.                               |
| `ui-timeline__table`        | slot      |                                                   | The table of the table view.                                               |
| `ui-timeline__window`       | slot      |                                                   | Rows not drawn yet, in the row list or the body: their text, a line a row. |
| `data-scale`                | attribute | `day`, `week`, `month`, `quarter`                 | The zoom level, on the root.                                               |
| `data-view`                 | attribute | `chart`, `table`                                  | The view, on the root.                                                     |
| `data-tier`                 | attribute | `major`, `minor`                                  | On a scale row: the larger unit above or the scale's unit below.           |
| `data-unit`                 | attribute | `day`, `week`, `month`, `quarter`, `year`         | On a scale row: its unit.                                                  |
| `data-kind`                 | attribute | `bar`, `milestone`                                | On an item.                                                                |
| `data-tone`                 | attribute | `neutral`, `info`, `success`, `warning`, `danger` | On an item: its tone.                                                      |
| `data-edge`                 | attribute | `start`, `end`                                    | On a handle: the end of the bar it moves.                                  |
| `data-side`                 | attribute | `start`                                           | On a milestone's label: it stands before the diamond.                      |
| `data-column`               | attribute |                                                   | On a row value and a heading: the built-in's name or the host column's id. |
| `data-columns`              | state     | `true`                                            | On the corner and the row list: row properties are shown.                  |
| `data-group`                | state     | `true`                                            | On a row label: the row has children.                                      |
| `data-expanded`             | state     | `true`                                            | On a group's row label: the group is expanded.                             |
| `data-major`                | state     | `true`                                            | On a gridline: a unit of the upper scale row starts there.                 |
| `data-selected`             | state     | `true`                                            | On a selected item.                                                        |
| `data-dragging`             | state     | `true`                                            | On an item while a pointer drags it.                                       |
| `data-readonly`             | state     | `true`                                            | On an item that does not move.                                             |
| `data-conflict`             | state     | `true`                                            | On a connector, and an item, that starts before it may.                    |
| `--ui-timeline-level`       | property  |                                                   | On a row label: the row's depth, from 1, for indentation.                  |

Hosts own item editing forms. See `TimelineEditorComposition` in `labs/src/composition-editors.tsx`, using Dialog, TextField, DateTimeField and NumberField with the reference stylesheet.
