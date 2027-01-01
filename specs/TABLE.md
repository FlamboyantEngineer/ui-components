# Table

`Table` shows records a reader scans, sorts, filters, selects, edits and acts on. It is built on React Aria's `Table`: columns and rows are plain data with render callbacks, and the table adds sorting by one or several columns, a search box and typed column filters, row selection, resizable, reorderable, hideable, pinned and grouped columns with a persisted layout, row groups with aggregates, nested rows and detail rows, cell editing, a summary row, rows pinned at the top or bottom, an edit history with undo and redo, row reordering by drag and drop or keyboard, pagination through [Pagination](PAGINATION.md), loading more rows, full-width loading, empty and error notices, and virtualization for long lists. `sortTableRows`, `filterTableRows` and `applyTableMove` are exported for callers that keep the order, the filtering or the pages of their rows themselves, and `formatCsv` and `formatTableCsv` for CSV export.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-TABLE-1 - Columns and rows

### UIC-TABLE-1.1 - Data-driven grid

`Table` shall render React Aria's grid semantics (`grid`, `columnheader`, `row`, `rowheader` and `gridcell` roles) named by its `aria-label` or `aria-labelledby`, with one row per item in `rows`, keyed by the item's `id`, and one cell per column. A cell shows `renderCell(row)` when the column has it, else the column's value (`getValue(row)`, else the row's property named by the column `id`) as text when it is a string or a number. A cell's content draws again only when its row object or its column object changes, not when focus, selection or a cell range moves, so `renderCell` is called again for a new row or column object. Content is React nodes; no HTML string is injected. The columns marked `isRowHeader`, or the first column when none is, name each row.

Row keys retain their primitive type, including numeric `1` and text `"1"`. Collection identities encode whitespace, so keys `"a b"` and `"ab"` keep separate accessible names, selections, expansion, cell ranges, editors, row actions and moves. Callbacks report the caller's original keys; `data-key` is an opaque collection identity.

Column ids containing whitespace shall likewise remain distinct in accessible names, sorting, widths and cell editing. A row may have the same id as a column: the two take separate collection keys.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-header.tsx`, `src/components/table/table-column.tsx`, `src/components/table/table-body.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/table.test.tsx`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`

### UIC-TABLE-1.2 - Column hooks

Data column headers and cells shall publish `data-kind="data"`, `data-align` (`start` by default, `center` or `end` from the column's `align`) and `data-column` with the column id; the selection and actions columns and their cells publish `data-kind="selection"` and `data-kind="actions"`.

Implementation: `src/components/table/table-header.tsx`, `src/components/table/table-column.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-1.3 - Accessible column names

Each column header shall carry its header content in `ui-table__column-label` and take its accessible name from it, or from the column's `textValue` when the header is not plain text. Buttons and checkboxes in header content are free of the header row's slots (its select-all checkbox): they need no `slot` and take none of its props, and the select-all checkbox keeps its slot. The actions column's label is the provider's `rowActions` string, which the stylesheet may hide visually.

Implementation: `src/components/table/table-header.tsx`, `src/components/table/table-column.tsx`, `src/utils/free-controls.tsx`, `src/core/strings.ts`
Verification: `src/components/table/table.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-1.4 - Hooks and caller attributes

`Table` shall carry the hooks below on a root element that holds the toolbar, the scroll area and the page navigation, append the caller's `className`, and forward `id`, `ref` and caller `data-*` attributes to that root. Its labelling (`aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`), selection and expansion props go to the grid; the table takes no other building-block prop.

Implementation: `src/components/table/table.tsx`, `src/components/table/use-table-grid.ts`, `src/components/table/table-props.ts`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-1.5 - Caller row attributes

`getRowAttributes(row)` shall return the caller's `data-*` attributes for a data row, nested rows included, which the row element carries beside its hooks so a stylesheet can mark whole rows (for example `data-change="added"` or `data-status="missing"`). They are caller hooks the caller documents: string and number values render as given, `true` renders `"true"`, and `false` or `undefined` leave the attribute out. A hook value the table or React Aria writes on the row (such as `data-selected`) wins over a caller attribute of the same name.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table-row.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-1.6 - Cell wrapping

`cellWrap` shall set how the table's cells wrap their text: `nowrap` (the default) keeps one line, `wrap` breaks between words and `anywhere` also breaks inside long unspaced values such as identifiers. A column's own `cellWrap` overrides it. Every data cell, summary cell and group aggregate cell of a data column publishes its resolved mode as `data-wrap` in every row, nested rows included, whatever its content, so the stylesheet draws the mode, for example with `white-space` and `overflow-wrap`. The mode changes no value, content, selection, action, focus or editing behaviour of the cell, and columns keep their widths and resizing. A virtualized table with a fixed row height clips wrapped text; one that measures its rows does not ([UIC-TABLE-7.5](#uic-table-75---measured-rows)).

Implementation: `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/table-structure.ts`, `src/components/table/table-footer.tsx`, `src/components/table/table-group-row.tsx`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-1.7 - Trailing actions

`trailingContent` shall render ordinary controls in one full-width final row, after any summary, including while the body shows a notice. Its controls stay focusable without selecting, dragging or activating a data row. Summary cells keep their existing behavior and notices still hide the summary. Omitting the prop leaves the table unchanged.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-footer.tsx`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-footer.test.tsx`, `e2e/table.spec.ts`

## UIC-TABLE-2 - Sorting and filtering

### UIC-TABLE-2.1 - Sort cycle

Pressing the header of a column with `allowsSorting`, by pointer or with Enter, shall cycle its sort through ascending, descending and unsorted. The sorted header carries `aria-sort="ascending"` or `"descending"` and `data-sort-direction`; other sortable headers carry `aria-sort="none"`. `onSortChange` receives each next descriptor, or `null` for unsorted.

Implementation: `src/components/table/use-table-sort.ts`, `src/components/table/table-sort.ts`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-rows.test.ts`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`

### UIC-TABLE-2.2 - Table-owned order

Without a `sortDescriptor` prop the table shall own the sort, starting from `defaultSortDescriptor`, and order the rows itself by the sorted column's values in one consistent order whatever the input order: empty values first (absent, null, empty text, `NaN` and an invalid date), then text naturally and ignoring case in the provider locale (UIC-TABLE-2.10), then numbers, booleans and dates numerically; descending reverses it. Rows the column cannot separate keep their given order, each value is read once per row, and the caller's array is never modified. A sort on a column that leaves `columns` is dropped and reported through `onSortChange` or `onSortDescriptorsChange`, so the column returns unsorted and no column that takes its id inherits it; a caller-owned sort on a missing column is ignored.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/use-table-sort.ts`, `src/components/table/table-sort.ts`, `src/components/table/table-rows.ts`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-rows.test.ts`, `src/components/table/use-table-sort.test.tsx`

### UIC-TABLE-2.3 - Caller-owned order

With a `sortDescriptor` prop the table shall render `rows` in the order given and only report the descriptor on the header. The exported `sortTableRows` orders rows the same way the table does.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/table-sort.ts`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-2.4 - Sort indicator

Every sortable header shall show exactly one decorative provider glyph in `ui-table__sort-icon`: `sort-none` while unsorted, `sort-ascending` or `sort-descending` while sorted. The glyph is hidden from assistive technology, so the header keeps its label as its name.

Implementation: `src/components/table/table-column.tsx`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-2.5 - Filtering

`isFilterable` shall draw a React Aria search field in the toolbar above the grid (`ui-table__toolbar`), named and labelled by `filterLabel` (the provider's `filterRows` string by default), that keeps the rows whose text (their string and number values in every column) contains every whitespace-separated term of the query, ignoring case and accents (`cafe` finds `Café`), as every collection filter in the library does. The query's terms are folded once per query, and each row's folded text is kept for that row and that array of columns, so a later keystroke only searches it. Escape or the clear button empties the query; an Enter or Escape that belongs to an input method composition stays the input method's, so an Escape that drops a composition keeps the text typed before it ([UIC-SEARCH-FIELD-1.4](SEARCH-FIELD.md#uic-search-field-14---keyboard)). Enter in the box never submits a form around the table. When nothing matches, the empty notice replaces the rows. Without `isFilterable` a query the table owns (typed before `isFilterable` turned off, or from `defaultFilter`) is set aside, so it never narrows the rows unseen; it applies again when the search box comes back.

Implementation: `src/components/table/table-search.tsx`, `src/components/table/table-toolbar.tsx`, `src/components/table/table-filters.ts`, `src/components/table/use-table-rows.ts`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-rows.test.ts`, `e2e/table.spec.ts`

### UIC-TABLE-2.6 - Sorting by several columns

`sortDescriptors` (controlled) or `defaultSortDescriptors` shall turn on multiple sort (and a caller that lets go of `sortDescriptors` without giving `sortDescriptor` leaves it on, with the last list), a list of sorted columns in priority order reported through `onSortDescriptorsChange`. A plain header press sorts by that column alone, stepping its direction from unsorted to ascending, descending and unsorted again; a press with Shift (pointer or Enter) keeps the other columns, adding the column last or stepping it in place, and removing it after descending. Each sorted header shows its direction glyph and `data-sort-priority` with its place from 1; React Aria's `aria-sort` and `data-sort-direction` mark the first column only, as ARIA allows one sorted header. The table orders its rows by each column in turn, a later column breaking the ties of the earlier ones, unless `sortDescriptors` is given, when the caller orders them; `sortTableRows` takes the list too.

Implementation: `src/components/table/use-table-sort.ts`, `src/components/table/table-sort.ts`, `src/components/table/table-header.tsx`, `src/components/table/table-column.tsx`
Verification: `src/components/table/use-table-sort.test.tsx`, `src/components/table/table-sort.test.ts`, `e2e/table.spec.ts`

### UIC-TABLE-2.7 - Caller-owned filtering

The search query and the column filter values shall form one filter object (`query` and `columns` by column id). With a `filter` prop the caller owns it: the table renders `rows` as given, filtered on a server or by the caller's own matcher, and its controls show the filter and report each change through `onFilterChange` with the whole object. Without one the table owns it, starting from `defaultFilter`, and filters the rows itself. The exported `filterTableRows(rows, { columns, filter, timeZone })` filters rows the way the table does, reading dates in `timeZone` (the table reads them in the provider's zone) or in local time without one.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/table-filters.ts`, `src/components/table/table.tsx`
Verification: `src/components/table/table-column-filter.test.tsx`

### UIC-TABLE-2.8 - Column filters

A column with `filter` shall draw a filter button in its header (`ui-table__column-filter`, a `Button` with the `filter` glyph named by the provider string `filterLabel` from the column's name) that opens an anchored dialog (`ui-table__column-filter-dialog`, a [Dialog](DIALOG.md) with `placement`) titled the same, holding the field of the filter's type: a `text` filter's [Text Field](TEXT-FIELD.md) named by the provider's `contains` string, a `number` filter's two [Number Fields](NUMBER-FIELD.md) for its bounds (`rangeFrom` and `rangeTo`), a `date` filter's date range [Date Time Field](DATE-TIME-FIELD.md), and a `set` filter's [Facet List](FACET-LIST.md) of its `options`, else the distinct values of the column (a date by its day in the provider's time zone, written for the locale) in `rows` and every row nested under them by `getChildRows`, expanded or not, filtered out or not, and on any page. The list shows 10 values, and more than 10 fold behind its "show more" button, which reveals 100 more at a press, with the ticked values first and a search over all of them, so a column of many distinct values never draws them all at once. The fields' code loads apart from the table, once the pointer enters or focus reaches a filter button or its dialog opens: until it has loaded, the dialog shows the `loading` notice and holds focus, which the field takes unless the reader moved it on, and a failed load shows an error with Retry. Each change filters the rows at once and the `clearFilter` button empties the column's filter. The header publishes `data-filtered` while its column filters rows. The button is a focusable child of the header, reached with ArrowRight while the header keeps Enter for sorting. Closing the dialog returns focus to the button itself, not to the header around it, so Enter there opens the filter again rather than sorting.

Implementation: `src/components/table/table-column-filter.tsx`, `src/components/table/table-filter-field.tsx`, `src/components/table/table-column.tsx`, `src/components/table/table.tsx`, `src/core/glyphs.tsx`, `src/core/strings/content.ts`
Verification: `src/components/table/table-column-filter.test.tsx`, `src/components/table/table-filter-loading.test.tsx`, `e2e/table.spec.ts`, `e2e/table-virtualized.spec.ts`

### UIC-TABLE-2.9 - Filter matching

The table shall match filters with small pure functions: a query term matches the text of a row's string and number values in any column; a `text` value keeps cells whose text contains it, ignoring case, composition and accents as [Text Match](TEXT-MATCH.md) normalizes text with `ignoreAccents` (UIC-TEXT-MATCH-1.1), as the query's terms do; a `number` range (`NumberBounds`, the shape [Filter Bar](FILTER-BAR.md) takes too) keeps number cells within its bounds, either of which may be open; a date range keeps cells holding a date (a `Date` of any same-origin window, read from the row by default or by the column's getter, which sorts and groups as one of the table's own), or text that starts with a real `YYYY-MM-DD` date, spaces around it aside, on or between its days, as the filter bar reads them: a text is on the day it writes, unless it is a date and time with an offset or a zone, which like a date is on its four-digit day in the provider's time zone (`useTimeZone`, the zone [Filter Bar](FILTER-BAR.md)'s matcher takes; `filterTableRows` takes it as `timeZone`) in years 1 to 9999 and as no day outside them or when invalid; a `set` value keeps cells whose value is one of its values. Empty text, an empty set and a range with no bound filter nothing and are dropped from the filter object.

Implementation: `src/components/table/table-filters.ts`, `src/components/table/table-rows.ts`, `src/utils/is-date.ts`
Verification: `src/components/table/table-filters.test.ts`, `src/components/table/table-rows.test.ts`

### UIC-TABLE-2.10 - Locale collation

The table shall collate text in the provider locale (React Aria's locale from [Provider](PROVIDER.md)) wherever it orders it: its own sort, its row groups and the values a `set` filter lists from the rows. Text orders by that language's alphabet, naturally for embedded numbers and ignoring case, so Swedish orders `Å`, `Ä` and `Ö` after `Z` while German orders them beside `A` and `O`. A change of locale reorders the rows, groups and filter values at once; numbers, booleans and dates still order by value, and ties keep their given order. The exported `sortTableRows(rows, { columns, sort, locale })` takes the locale, a BCP 47 tag, so a caller sorts as the table does.

Implementation: `src/components/table/table-rows.ts`, `src/components/table/table-sort.ts`, `src/components/table/table-groups.ts`, `src/components/table/table-filters.ts`, `src/components/table/use-table-rows.ts`, `src/components/table/use-table-grouping.ts`, `src/components/table/table-column-filter.tsx`, `src/utils/intl-format.ts`
Verification: `src/components/table/table-locale.test.tsx`, `src/components/table/table-rows.test.ts`

### UIC-TABLE-2.11 - Reused derivations

The table shall derive the rows it presents in three steps, each kept for one table and redone only when its own inputs change: building the nested rows (from `rows` and `getChildRows`), filtering them while the table owns the filter (from the built rows, `columns`, the filter and whether the search box is drawn), and sorting them while the table owns the sort (from the filtered rows, `columns`, the sort and the locale). A new sort therefore calls no `getChildRows` and reads no value for the filter again, and a new filter calls no `getChildRows`; new `rows`, a new `getChildRows` or new `columns` redo the steps that depend on them. The steps hold only the latest result, never modify the caller's rows, and keep the order, stable ties, page reset and caller-owned sorting and filtering of [UIC-TABLE-2.2](#uic-table-22---table-owned-order) to [UIC-TABLE-2.7](#uic-table-27---caller-owned-filtering) and [UIC-TABLE-10.3](#uic-table-103---back-to-the-first-page); the table offers no cache setting.

Measured with React rendering the table's row hook in the unit test environment, with a search query and a sorted column: for 20,000 flat rows a sort change went from 250 to 300 ms, 20,000 `getChildRows` calls and 20,000 reads of each searched column to 4 to 76 ms with none of them; for 5,000 rows of four nested rows each, from 270 to 340 ms and 25,000 `getChildRows` calls to 1 to 6 ms with none. Sorting still reads each sorted value once per row.

Filtering and sorting keep a row's node, the object React Aria caches its drawn row by, whenever the row keeps its children in the same order, so a sort or filter does not draw a kept row again for a new node, and a table that does not reorder neither indexes its rows for reordering nor makes its rows' movability depend on the sorted or filtered rows. Cells of a column without `renderCell`, `renderEditor` or `allowsEditing` hold plain text, skip the cell element that hands focus from a control to the grid, and pass React Aria one content element instead of a function when they draw no drag handle or expand button. Measured in a production build, a 10,000-row virtualized table went from 1,040 to 1,370 ms to about 380 ms for the first sort click (about 730 ms for the second, which reverses every row) and from 340 ms to about 80 ms for a key typed in its search box; the rest is React Aria building its collection again.

With no pinned keys the initial derivation reads each row's ID once to build its node, including when the caller supplies the current page. When the current page contains every presented row, the page and full view share the nodes and rows.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/table-tree.ts`, `src/components/table/table-data-cell.tsx`, `src/components/table/use-table-reorder.tsx`
Verification: `src/components/table/table-derivations.test.tsx`, `src/components/table/use-table-rows.test.tsx`, `src/components/table/table-tree.test.ts`

## UIC-TABLE-3 - Selection and row actions

### UIC-TABLE-3.1 - Selection

The table shall select rows through the selection props (`selectionMode` `none`, `single` or `multiple`, `selectionBehavior` `toggle` or `replace`, `selectedKeys`, `defaultSelectedKeys`, `disabledKeys`, `disallowEmptySelection`, and `onSelectionChange` with the new `Selection`), controlled or not; without `selectedKeys` the table holds the selection itself and hands it to React Aria's grid. Multiple selection adds a leading checkbox column whose header checkbox selects every enabled row (`all`, on every page), and is disabled while a loading, empty or error notice stands for the rows and while the table presents no enabled row, when Control or Command with A selects nothing either, so rows that arrive later are never selected unseen; unticking a row of that selection leaves every other enabled row the table presents selected, on other pages and in closed groups too; each checkbox draws the `check` glyph when selected, the `minus` glyph when indeterminate and nothing otherwise, and takes React Aria's localized names. In both stylesheets its empty box has the edge and the corner of an empty `Checkbox`. Disabled rows are never selected. Selection, disabled rows and expansion follow the shared iterable key contract (UIC-COMPOSITION-4.1) on rerender, including the rows available for editing.

Implementation: `src/components/table/table-header.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/table-aria-keys.ts`, `src/components/table/use-table-selection.ts`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-body.test.tsx`, `e2e/table.spec.ts`, `src/components/table/table-aria-keys.test.ts`, `src/components/table/use-table-selection.test.tsx`

### UIC-TABLE-3.2 - Row action

`onRowAction` shall receive the key of a row the reader activates (as React Aria defines activation for the selection mode); activating a notice, detail or summary row never calls it.

Implementation: `src/components/table/table.tsx`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-3.3 - Row actions slot

`renderRowActions(row)` shall render its content in a trailing actions cell per row, in a column `actionsColumnWidth` pixels wide (44 by default). Controls in it perform their own action without selecting or activating the row.

Implementation: `src/components/table/table-header.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/table.test.tsx`

### UIC-TABLE-3.4 - Focus on cell controls

A control inside a cell (a row action, a selection checkbox, a cell's own content or a detail row's content) shall keep focus when it takes it, by keyboard, pointer or `focus()`, in flat and nested rows: the cell becomes the grid's focused cell, so the grid never moves focus to another row or cell. The control keeps focus and its element while it turns pending or unavailable (`focusableWhenDisabled`) and while rows are added around it with stable row IDs, and the arrow keys move on from its cell when it is not a text control. A text control in a cell (a text input, a slider or select, a text area, editable content, or an element with role `textbox` or `combobox`) keeps every key but Tab and Escape: the arrow keys, Home, End and typed characters are its own, and neither the grid's navigation nor its typeahead take them.

A listbox picker button (a native button or an element with role `button`, with `aria-haspopup="listbox"`) shall keep these same keys, including when a child of its trigger receives the event. ArrowDown opens its own list without moving the cell or selecting a row; Escape returns focus to its trigger. Ordinary buttons and menu buttons keep the grid's existing arrow navigation.

A text control inside a column header shall keep the same editing keys, without sorting or navigating the grid. Pointer activation of a nested control shall run only the control. Control+Enter and Meta+Enter skip the collection's handlers and reach enclosing shortcuts; plain Enter remains with the field. Focusing and activating the column header directly shall still sort an enabled sortable column.

Implementation: `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/table-column.tsx`, `src/utils/text-control-keys.tsx`
Verification: `src/components/table/table-cell-focus.test.tsx`, `src/components/table/table-column-controls.test.tsx`, `src/components/table/table-picker-controls.test.tsx`, `e2e/table.spec.ts`, `src/utils/text-control-keys.test.tsx`

### UIC-TABLE-3.5 - Repeated selection events

`allowDuplicateSelectionEvents` shall default to false. When enabled, a reader's pointer or keyboard selection press shall call `onSelectionChange` even when the selected keys are unchanged. Passive controlled rerenders, disabled rows and a row's nested controls shall not emit selection callbacks. Selection values, bulk selection, toggle/replace behavior and row actions retain their existing contracts.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-props.ts`
Verification: `src/components/table/table-repeat-selection.test.tsx`, `e2e/table-selection.spec.ts`

## UIC-TABLE-4 - Column sizing

### UIC-TABLE-4.1 - Column widths

Each data column shall size from its `width` (pixels, a percentage, an `fr` share or `content`; `1fr` by default), `minWidth` and `maxWidth` (75 pixels when a flexible column declares no minimum), as a CSS grid track in a static table (UIC-TABLE-4.6) and through React Aria's resizable table container in a virtualized one, with a maximum never below the minimum and pixel widths kept inside the bounds. `content` fits the rendered header and cells as described in UIC-TABLE-4.5. The selection column is 44 pixels wide and the actions column `actionsColumnWidth` pixels.

Implementation: `src/components/table/column-sizing.ts`, `src/components/table/table-header.tsx`, `src/components/table/table-column.tsx`
Verification: `src/components/table/column-sizing.test.ts`, `src/components/table/table.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-4.2 - Resizing

A column with `allowsResizing` shall draw a column resizer (`ui-table__resizer`) holding a slider named `Resize <column>` (the provider's `resize` string, with the column's name read from its header through `aria-labelledby`), whose value is the column's width in pixels, a relative column's (`fr`, percentage or `content`) as it is drawn: the table's own in a static table, React Aria's in a virtualized one. The reader resizes by dragging it, by mouse, pen or touch (the table's own resizer takes `touch-action: none` inline, as React Aria's does, so the browser does not take a finger's sideways drag as a pan and cancel it), or from the keyboard by focusing the header, pressing ArrowRight to reach the resizer, Enter to start, the arrow keys to resize by 10 pixels (mirrored right to left) within the column's bounds, and Enter, Space, Tab or leaving the resizer to keep the width, or Escape to return to the width it began at. A keyboard resize that no arrow key changed keeps nothing, persists nothing and reports nothing however it ends, so a relative column (`fr`, percentage or `content`) keeps flexing. While a keyboard resize lasts, the arrow keys resize instead of moving through the grid. A value set on the slider without keys, as a touch screen reader does, resizes the column to it within its bounds and ends the resize, reported once. A drag is measured in layout pixels, so an ancestor scale or zoom moves the edge with the pointer, and a cancelled drag (a lost pointer or pointer capture, or Escape in a static table, which then reaches nothing else) returns to the width it began at in every sizing mode, with nothing kept, persisted or reported. A press on the resizer neither sorts nor selects the column. The column redraws live during the gesture as a pixel track, and once it ends the widths the reader set go into the column layout's `widths` ([UIC-TABLE-8.2](#uic-table-82---column-layout)), reported once through `onColumnLayoutChange`: the resized column's pixels and the widths kept before. A resize belongs to the widths' owner, the provider's storage adapter and `persistKey`: when the owner changes, or the resizer goes (its column is removed or hidden, stops allowing resizing, or the table becomes virtualized), a resize under way is cancelled. Its preview is dropped, pointer capture is released, the grid gets its arrow keys back, and nothing is kept, persisted or reported, under the old owner or the new. The table's resizer publishes `data-hovered`, `data-resizing` and `data-focus-visible`.

Implementation: `src/components/table/use-column-widths.ts`, `src/components/table/table-column.tsx`, `src/components/table/table-column-resizer.tsx`
Verification: `src/components/table/use-column-widths.test.tsx`, `src/components/table/table-resize-sessions.test.tsx`, `e2e/table.spec.ts`, `e2e/table-covered-edges.spec.ts`, `src/utils/pointer-drag-escape.test.tsx`

### UIC-TABLE-4.3 - Kept widths

The widths a resize leaves shall be the column layout's `widths`: controlled through `columnLayout`, started from `defaultColumnLayout`, and with `persistKey` stored with the rest of the layout ([UIC-TABLE-8.3](#uic-table-83---persisted-layout)). Only the widths the reader set are kept, so a column never resized follows a later change to its declared width. Widths of unknown columns and unusable values are ignored, and pixel widths are kept inside the column's bounds.

Implementation: `src/components/table/use-column-widths.ts`, `src/components/table/column-sizing.ts`
Verification: `src/components/table/use-column-widths.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-4.4 - Sizing helpers

The table shall size columns with small pure functions: a usable explicit width is a positive pixel count, percentage or `fr` share; a column's maximum is never below its minimum; pixel widths are kept inside the bounds; a column renders at its usable stored width, else its declared width (measured for `content`), else `1fr`; and only the usable explicit widths of known columns are taken from a resize report or from storage. The word `content` is a declaration, never a persisted measurement.

Implementation: `src/components/table/column-sizing.ts`
Verification: `src/components/table/column-sizing.test.ts`

### UIC-TABLE-4.5 - Content-sized columns

`width="content"` shall fit the widest rendered header or data cell in the column, including controls and the containing page's typography and spacing, using measured pixel tracks. Measurements shall update after cell or header content changes, host size changes and fonts finish loading, and may shrink as well as grow. A host re-render and attributes moving between rows, such as focus, hover or selection, measure nothing again, and a measurement copies only the measured columns' cells. Only the containing table's own cells shall be treated as members of a measured column; synthetic group, detail, notice and trailing rows shall not influence the measurement. A virtualized table measures its rendered cells; it does not render unseen rows to measure them. Widths are measured in layout pixels: an ancestor `transform` scale or CSS `zoom` is accounted for once, so a content track keeps the same CSS width at any scale and is only drawn larger or smaller.

Before layout is available, the column shall use its minimum, or 75 pixels without one. Measurements and explicit resizes obey numeric `minWidth` and `maxWidth`, with a maximum never below the minimum. An explicit resized or restored width takes precedence over measurements until the caller removes that stored width. Measurements alone shall neither call `onColumnLayoutChange` nor persist a width. Columns without `width` retain `1fr`; flexible columns share the remaining width and the existing scroll container handles tracks wider than the available space. Data column headers publish `data-sizing`: `content` while measured, `flex` for an `fr` track, and `fixed` for an explicit pixel or percentage track, including a restored resize.

Implementation: `src/components/table/column-sizing.ts`, `src/components/table/measure-content-widths.ts`, `src/components/table/use-content-widths.ts`, `src/utils/use-watched-element.ts`, `src/components/table/table-column.tsx`, `src/components/table/table-header.tsx`, `src/components/table/table.tsx`, `labs/src/table-content-contracts.tsx`
Verification: `src/components/table/column-sizing.test.ts`, `src/components/table/use-content-widths.test.tsx`, `src/utils/use-watched-element.test.tsx`, `e2e/table-content-contracts.spec.ts`

### UIC-TABLE-4.6 - CSS column layout

A static table shall lay out its columns in CSS, so flexible and percentage columns follow the container's size in the same frame as the container changes, with no measuring pass between them. The grid publishes the measured `--ui-table-columns`, its column tracks in display order: a pixel width as pixels, a percentage clamped to the column's bounds, an `fr` share as `minmax(<minimum>, <share>)`, the selection column's 44 pixels and the actions column's `actionsColumnWidth`. The reference stylesheet draws the grid as a CSS grid whose sections and rows are subgrids sharing those tracks; spanning notice cells take every track, and a group header cell publishes the measured `--ui-table-span`, its number of columns. Flexible columns keep their declared weights until a bound stops them: a share with a `maxWidth` is drawn as its weight in units of share kept inside its bounds, where a unit is the room the fixed tracks leave split by weight, less every cap that stops a share, so an unreached cap changes nothing and a reached one leaves its room to the other shares by their weights; the uncapped shares take what remains as `fr`. A static and a virtualized table with the same columns lay out the same widths. Tracks wider than the scroll area overflow it, which scrolls sideways. A virtualized table keeps React Aria's measured layout and publishes no tracks.

Implementation: `src/components/table/table-grid-tracks.ts`, `src/components/table/table-scroll.tsx`, `src/components/table/table.tsx`, `src/components/table/table-group-header.tsx`, `labs/reference/table.css`, `labs/src/table-content-contracts.tsx`
Verification: `src/components/table/table-grid-tracks.test.ts`, `e2e/table-fluid-columns.spec.ts`

## UIC-TABLE-5 - Reordering

### UIC-TABLE-5.1 - Drag and drop

With `reorder`, the first cell of each row shall start with a [Drag Handle](DRAG-HANDLE.md) (`ui-table__drag-handle`, named `Drag <row>` by React Aria). Dragging a row by pointer from anywhere on it, the handle's cell included ([UIC-DRAG-HANDLE-2.2](DRAG-HANDLE.md#uic-drag-handle-22---dragging-from-the-handles-cell)), or from the keyboard with Enter on its handle, the arrow keys and Enter, shall report one `reorder.onMove({ keys, targetKey, position })` with `position` `before` or `after`, while a `ui-table__drop-indicator` row marks the drop position. The keyboard drop target steps through the rows in their order, not by where they are drawn, so a row stuck at an edge of a scrolled area (UIC-TABLE-18.4) neither traps a keyboard drag in its table nor stalls one in another table on the page, since every keyboard drag visits each table's drop targets. Drop positions that would leave the order unchanged are refused, read from the rows' positions indexed once per render, so starting a keyboard drag, which checks every drop position, costs time in proportion to the rows, not their square. A dragged row carries its `id` as text (`text/plain`) to other drop targets. The table never reorders its rows itself. A sort the table owns (an uncontrolled `defaultSortDescriptor` or a header press without `sortDescriptor`) suspends reordering: no handles are drawn, no row drags and Alt+Arrow keys are left alone, since the table would sort a moved row straight back; under a sort the host controls, moves stay the host's business. Reordering moves the top-level rows of the current page; nested, detail and summary rows never move and nothing lands beside them. While the table reorders, which `reorder` turns on and grouping suspends unless UIC-TABLE-5.7 is selected, its root publishes `data-reordering`. A table that has not reordered hands React Aria no drag and drop hooks, so it makes no drag state and a development build logs no warning about a missing drag button. The first time `reorder` turns on, the grid mounts afresh with the hooks, keeping its selection, expansion and scroll position (the scroll area is outside the grid), and focus returns to the row that held it. From then on the hooks stay, disabled while the table does not reorder: turning `reorder` off and on again keeps every row mounted with its focus, scroll position, selection and expansion, and grouping or ungrouping a reorderable table keeps the grid mounted with its selection and scroll position while its rows move under their group rows, so `data-allows-dragging` stays on the grid and stylesheets key reordering styles off `data-reordering`. The grid keeps the caller's `aria-describedby`, which React Aria would clear from a grid that takes drops. A press in a text control inside a row never drags it ([UIC-DRAG-HANDLE-2.3](DRAG-HANDLE.md#uic-drag-handle-23---text-controls-and-resizers-in-draggable-rows)).

Implementation: `src/components/table/use-table-reorder.tsx`, `src/components/table/table-reorder-groups.ts`, `src/utils/use-reorder-drag-and-drop.ts`, `src/utils/use-collection-drag-and-drop.ts`, `src/components/table/use-ordered-drop-keys.ts`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/use-table-reorder.test.tsx`, `src/components/table/table-reorder-groups.test.ts`, `src/components/table/use-ordered-drop-keys.test.tsx`, `e2e/table.spec.ts`, `src/utils/use-collection-drag-and-drop.test.tsx`

### UIC-TABLE-5.2 - Fixed rows

A row for which `reorder.canMove` returns false shall not move: its handle is disabled in ordinary reordering (omitted in UIC-TABLE-5.7), drags starting on it are refused and Alt+Arrow keys leave it in place. Disabled rows are never dragged. Other rows may still be dropped beside it. A drop is checked against the rows as they are when it lands: of the dragged rows, only those still shown, enabled and accepted by `canMove` move, and a drop with none of them reports nothing.

Implementation: `src/components/table/use-table-reorder.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/use-table-reorder.test.tsx`

### UIC-TABLE-5.3 - Keyboard moves

Alt+ArrowUp and Alt+ArrowDown with focus on a movable row, or inside it except in a text control (a field, editable content such as the cell editor), shall report a move of that row before the previous row or after the next one. At either end the keys are claimed and nothing moves. Once the row has its new place, a visually hidden `role="status"` region in the table announces the row's name with it (the provider's `itemMoved`): its position among the rows drawn, or among those of its group. The place is read from what the owner renders, so a move it turns down announces nothing.

Implementation: `src/components/table/use-table-reorder.tsx`, `src/utils/use-reorder-drag-and-drop.ts`, `src/utils/move-status.tsx`
Verification: `src/components/table/use-table-reorder.test.tsx`, `e2e/table.spec.ts`, `src/utils/move-status.test.tsx`

### UIC-TABLE-5.4 - Move helper

`applyTableMove(rows, move)` shall return a copy of `rows` with the moved rows, in their current order, placed before or after the target, leaving the input unchanged.

Implementation: `src/components/table/table-rows.ts`
Verification: `src/components/table/table-rows.test.ts`

### UIC-TABLE-5.5 - Dragging by the handle only

`reorder.dragTrigger="handle"` shall let only a row's enabled drag handle start its pointer drag: rows render without `draggable`, and a primary press on the handle makes its row draggable until the press or the drag ends ([UIC-DRAG-HANDLE-2.1](DRAG-HANDLE.md#uic-drag-handle-21---dragging-by-the-handle-only)), so a press elsewhere in the row selects, activates or does what the browser does with it, without dragging. `row`, the default, drags from anywhere on the row. Keyboard drags start from the handle either way.

Implementation: `src/components/table/use-table-reorder.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/drag-handle/drag-handle.tsx`
Verification: `src/components/table/use-table-reorder.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-5.6 - Drag preview

`reorder.renderDragPreview(rows)` shall draw the image that follows the pointer during a drag, such as a count of several dragged rows, from the dragged rows in their current order, inside `ui-table__drag-preview` with `data-count` holding their number, instead of the browser's picture of the row.

Implementation: `src/components/table/use-table-reorder.tsx`, `src/utils/use-reorder-drag-and-drop.ts`
Verification: `src/components/table/use-table-reorder.test.tsx`

### UIC-TABLE-5.7 - Moves within a group

`reorder.grouped="within-group"` shall explicitly allow controlled moves of visible top-level data rows inside their current leaf group. The default shall continue to suppress grouped reordering. The table shall keep reporting `onMove({ keys, targetKey, position })`; it never changes row order or group values itself. Every moved row and target shall belong to the same expanded leaf group on the current page. Cross-group requests, synthetic group headers, collapsed-group rows, nested data rows and detail or summary rows shall not be targets or move sources. A selection spanning groups shall not move across those boundaries. An active sort shall suspend grouped moves.

`canMove` and disabled-row checks shall still decide which data rows may move. Group-constrained moves shall draw handles only for eligible rows; group headers and fixed rows draw none. Other rows may land beside a fixed data row in the same group, preserving the ordinary fixed-row rule. Pointer dragging, keyboard dragging and Alt+Arrow moves shall share the same live validation; Alt+Arrow stops at a leaf-group boundary, and Escape cancels a keyboard drag without reporting a move. Row keys and caller attributes remain unchanged after a controlled move.

Implementation: `src/components/table/table-reorder-groups.ts`, `src/components/table/use-table-reorder.tsx`, `src/components/table/use-table-grid.ts`, `src/components/table/use-table-model.ts`, `src/components/table/table-data-cell.tsx`, `labs/src/table-content-contracts.tsx`
Verification: `src/components/table/table-reorder-groups.test.ts`, `src/components/table/table-group-reorder.test.tsx`, `e2e/table-content-contracts.spec.ts`

## UIC-TABLE-6 - Notices

### UIC-TABLE-6.1 - Notice row

While loading, empty or failed, the table shall replace its rows with one full-width row (`ui-table__state-row` with `data-variant`) whose cell spans every column, including the selection and actions columns, while the headers and the table's name stay. An error wins over loading, and loading over empty. The notice row is named by its spanning cell, so assistive technology reads the notice as the row's name and no reference points at a missing row header. It can take focus, so its controls stay reachable, but it is never selected, dragged or passed to `onRowAction`. A table without data columns draws no selection or actions column and no rows, rather than failing.

Implementation: `src/components/table/table-body.tsx`, `src/components/table/table-spanning-row.tsx`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table-body.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-6.2 - Loading

`loadingState="loading"` shall show the library's loading `EmptyState` (a polite status) reading `loadingMessage`, the provider's `loading` string by default. The table is not marked `aria-busy`, which would hold the status back.

Implementation: `src/components/table/table-body.tsx`, `src/components/table/table.tsx`
Verification: `src/components/table/table-body.test.tsx`

### UIC-TABLE-6.3 - Empty

A table with no rows to show shall show the library's `EmptyState` reading `emptyState`, the provider's `noResults` string by default.

Implementation: `src/components/table/table-body.tsx`
Verification: `src/components/table/table-body.test.tsx`

### UIC-TABLE-6.4 - Error

`errorMessage` shall show the library's `InlineError` (an alert) with that message and, with `onRetry`, a retry button that works by pointer and keyboard without selecting or activating a row.

Implementation: `src/components/table/table-body.tsx`
Verification: `src/components/table/table-body.test.tsx`, `e2e/table.spec.ts`

## UIC-TABLE-7 - Layout

### UIC-TABLE-7.1 - Size

`size` (`md` by default, or `sm`) shall publish `data-size` on the root, from which the stylesheet sets the row height.

Implementation: `src/components/table/table.tsx`
Verification: `src/components/table/table.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-7.2 - Sticky header

`stickyHeader` shall publish `data-sticky-header` on the root, from which the stylesheet keeps the header in view while a bounded scroll area scrolls. Inside an overlay [Scroll Region](SCROLL-REGION.md) with `scrollbarInset="header"`, Table shall register its actual header through `useScrollRegionHeaderRef`, including both rows of grouped column headers. The region shall measure the full header without caller registration or DOM queries; changing or removing the header releases its registration. Without a header inset, Table shall register no header.

Whatever stays in view at an edge of the scroll area while it scrolls (the header of a `stickyHeader` or virtualized table, a sticky summary, and the rows pinned at that edge) covers the rows beneath it. The scroll area (`ui-table__scroll`) shall publish the heights they cover as `--ui-table-covered-start` and `--ui-table-covered-end`, counting only what the stylesheet makes stick (a static table's own header, summary and pinned rows, or React Aria's sticky wrapper around a virtualized header), read when the grid, the header or the summary changes size and before each key press and focus move inside the area. The reference stylesheet sets them as the area's `scroll-padding-block`, so every reveal, React Aria's and the browser's (moving focus by Arrow Up, Page Up, a handle's `revealKey` or `focusKey`), stops a row clear of the header and pinned rows instead of under them.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-header.tsx`, `src/components/table/table-group-header.tsx`, `src/components/table/table-scroll.tsx`, `src/components/table/use-covered-edges.ts`, `labs/reference/table.css`
Verification: `src/components/table/table.test.tsx`, `src/components/scroll-region/scroll-region.test.tsx`, `e2e/table.spec.ts`, `e2e/scroll-region.spec.ts`, `e2e/table-covered-edges.spec.ts`

### UIC-TABLE-7.3 - Virtualization

`virtualized` shall render the grid through React Aria's `Virtualizer` with its table layout and publish `data-virtualized` on the root: only the rows in view of the scroll area, plus a small buffer and the summary row ([UIC-TABLE-12.1](#uic-table-121---summary-row)), are in the document, at `rowHeight` pixels each (with `virtualized` set, 40 by default, 32 at size `sm`, and for a `rowHeight` or `estimatedRowHeight` that is not a finite number above 0, [UIC-COMPOSITION-7.1](COMPOSITION.md#uic-composition-71---sizes-and-counts)) or at their measured heights ([UIC-TABLE-7.5](#uic-table-75---measured-rows)), and scrolling reaches the last row. The stylesheet bounds the scroll area's height. The rows take the scroll area's width and ask for none, so the table narrows again with the column it is in. Its cells are not table cells, so the reference stylesheet centres their content in the row and places it by the column's `align`, controls included.

Without `virtualized`, a table shall virtualize by itself when its current [page](#uic-table-101---pages) holds more than 100 data rows after filtering and sorting, counting all retained descendants even under closed branches, and virtualizing changes nothing a reader sees: no column has a `pin`, `pinnedRows` pins no row, and no cell wraps (`cellWrap` and every column's `cellWrap` are unset or `nowrap`) when `rowHeight` is a number. A table that pins, or wraps in rows of a fixed height, keeps drawing every row, since a virtualized table pins nothing and clips wrapped text at a fixed row height. A table that virtualizes by itself with no `rowHeight` measures its rows ([UIC-TABLE-7.5](#uic-table-75---measured-rows)), so opened details, tall cells, wrapped text and trailing content take the height they have when every row is drawn. `virtualized={false}` keeps every row drawn and `virtualized` forces virtualizing. A virtualized table in a container without a bounded height grows to its rows and follows the page's scroll, drawing the rows as they come into view. Crossing the threshold, or turning `virtualized` on or off, mounts React Aria's table and the scroll area afresh and keeps focus on the row, cell or control that held it, the selection and the reader's place: the row at the top of the view stands there again, at the same distance, whatever heights the rows above it take now, so a page of rows arriving under `onLoadMore` leaves the reader where they were. When the focused row is gone in the same change, as after deleting or moving it, the next row takes focus, else the one before. Focus returns to that row only if it left with the old grid: a reader who pressed on blank content or moved focus elsewhere keeps focus where they put it, the row takes focus without scrolling the page, and a row not drawn within a few frames is not waited for. The place is restored as the new content grows and its rows are measured, for a few frames at most; an offset the content can no longer reach stays where the browser clamps it, and any scroll by the reader or by code, such as revealing a row, ends the restore. While focus is in a control of the grid, such as a field, a button, an open cell editor or a column's filter, or in an overlay opened from one (a menu, a popover), crossing the threshold waits: the table keeps the mode it has, so typed text, an open menu and the focus in it stay, and follows its count once focus lands on a row or cell or leaves the grid. More than 1,000 rows are never drawn in full to wait, and `virtualized` set by the owner applies at once. Counting stops past 100 rows. A 1,000-row table of six columns mounts in about a sixteenth of the time it takes to draw every row.

On the server and while hydrating, a table that virtualizes knows no viewport, so a virtualizer would draw no row: it draws instead its first `serverRowCount` rows (20 by default, nested rows and group rows counted in reading order) as a plain table without `data-virtualized`, so the first paint shows data, and virtualizes from the first client render after hydration, mounting the grid afresh as crossing the threshold does. The limit applies at every depth, including within the last branch of a group. React Aria's collection is handed only those rows: it builds a table's server collection by committing it once per row, each commit reading every row so far, so every row would cost time growing with the square of the rows (seconds for a few thousand). A table that does not virtualize draws every row on the server.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-scroll.tsx`, `src/components/table/table-virtualization.ts`, `src/components/table/table-virtualizer.tsx`, `src/components/table/use-table-grid.ts`, `src/utils/use-held-virtualization.ts`, `src/utils/use-remounted-collection.ts`, `src/utils/use-carried-scroll.ts`, `src/utils/use-carried-focus.ts`, `src/utils/walk-tree.ts`
Verification: `src/components/table/table.test.tsx`, `src/components/table/table-scroll.test.tsx`, `src/utils/use-held-virtualization.test.tsx`, `src/components/table/table-virtualization.test.ts`, `src/utils/use-carried-focus.test.tsx`, `e2e/table.spec.ts`, `e2e/table-virtualized.spec.ts`, `src/components/table/table-server.test.tsx`, `src/components/table/table-hydration.test.tsx`, `e2e/contained-width.spec.ts`

### UIC-TABLE-7.4 - A layout on React Aria's public API

A virtualized table shall compose React Aria's table layout through its public `Layout` API alone: it creates the layout, forwards the virtualizer, the options, size updates and drop targets to it, and reads only the layout infos, layout info by key and content size it returns. It shall not read, replace or wrap a protected or private member of the layout, and no React Aria layout type appears in a public declaration (UIC-PRIMITIVES-2.1). The two behaviours the public layout lacks are added around what it returns:

- **Group header row** ([UIC-TABLE-8.7](#uic-table-87---column-groups)): the visible rectangle is asked for one group row height higher, and every layout info it returns below the table header's top moves down by that height, while the table header grows by it. The content is that much taller, and a drop target is looked up that much higher.
- **Summary row** ([UIC-TABLE-12.1](#uic-table-121---summary-row)): React Aria lays out only the rows in view, so the summary rows it leaves out are placed where its footer row group reserves them, one row height each, with each cell under its columns' header cells, and kept while their place and size stay the same. When the summary scrolls into view, React Aria's own layout infos for it are used.

Before this composition the table read the layout's `rootNodes` and `requestedRect` and replaced its `buildRowGroup` and `buildHeaderRow`, protected members that may change within the declared `react-aria-components` range. The browser tests cover scrolling to the end, the group row, a column resize, the summary and keyboard navigation, so a dependency update that changes what the layout returns fails them.

Implementation: `src/components/table/table-virtualizer.tsx`, `src/primitives/collections.ts`
Verification: `src/components/table/table-virtualizer.test.tsx`

### UIC-TABLE-7.5 - Measured rows

`rowHeight="auto"`, or no `rowHeight` in a table that virtualizes by itself ([UIC-TABLE-7.3](#uic-table-73---virtualization)), shall make a virtualized table measure each row's natural height, so wrapped cells and opened detail rows take the height their content needs, and publish `data-measured-rows` on the root. A row takes `estimatedRowHeight` pixels (40 by default, 32 at size `sm`) until it is drawn and measured; its height is then the tallest of its drawn cells, and the rows after it move by the difference, so the rows stack without overlaps or gaps and scrolling reaches the last row and the summary row. A row is measured again when its content changes, when a column is resized and when its cells change size for another reason, such as fonts finishing loading, and keeps its measured height while it scrolls out of view and back, and while the table is resized, hidden and shown again: the rows drawn are then measured at the new width and the others keep their last height until they are drawn, so the row at the top of the view stays there. The header rows, the group header row and a summary row out of view keep `estimatedRowHeight`; a summary row in view is measured like any row. The reference stylesheet gives measured cells a fixed row's minimum height and lets them grow past their row (`height: auto` with a `min-height` of the row's); a stylesheet that fixes a measured cell's height cuts off content that grows by itself. A fixed height remains the default of `virtualized`, and turning measuring on or off keeps the rows, focus and selection.

Measuring has costs that a fixed height does not, and they are kept visible rather than hidden:

- A row is measured only once it is drawn, so rows scrolled into view above the view can be taller or shorter than their estimate and move the rows below them by the difference. An `estimatedRowHeight` close to the typical row keeps this small. React Aria's virtualizer offers a scroll anchor for this only through a hook it marks unstable, and that anchor restores a scroll position it saw before a focus scroll (Ctrl+Home, for example) finished, so the table does not use it. A focus move scrolls to where the focused row was estimated to be, so when measuring changes the content's size, the table reveals the focused element again (nearest edge), until anything else scrolls (the reader, over the table or beside it, the page around the table, or code, such as revealing a row) or focus leaves the table; Ctrl+End then shows the summary row even when it measures taller than its estimate.
- React Aria draws only the columns in view, so a row's height comes from its drawn cells; a taller cell in a column scrolled into view sideways makes the row taller when it is drawn.
- Each measurement writes the cell's size: scrolling 120 steps through the measured-rows lab wrote styles about 16 times as often as with fixed rows (7437 against 449), at the same median frame time (34 against 33 ms for two frames) and a slightly higher 95th percentile (47 to 51 against 43 to 46 ms), with the same number of rows in the document.

Implementation: `src/components/table/table.tsx`, `src/components/table/table-virtualizer.tsx`, `src/utils/measured-layout.ts`, `src/utils/use-focus-kept-in-view.ts`, `labs/reference/table.css`
Verification: `src/components/table/table-virtualizer.test.tsx`, `src/utils/use-focus-kept-in-view.test.tsx`, `e2e/collection-place-kept.spec.ts`, `e2e/table-virtualized.spec.ts`

### UIC-TABLE-7.6 - Unchanged props render nothing

`Table` shall be memoized: when its parent renders again with props that are each the same value as before (`rows`, `columns` and callbacks keep their identity), no row or cell renders again. An array or Set prop changed in place since the last render, such as a selected key array, counts as changed ([UIC-COMPOSITION-4.1](COMPOSITION.md#uic-composition-41---library-owned-keyed-siblings)). A caller keeps those props stable, for example with `useMemo` and `useCallback`, so that state beside the table, such as a text field, does not render the table on every key. A changed row object renders that row again, and only that row: every other row object keeps the node built from it (with the same child rows), pinned rows included, so a committed cell edit, a live update or an appended row draws one row, not the table. A new column width (a finished resize, a stored or controlled layout with new widths) changes neither which columns show nor their order, so it draws no row. A selection draws the rows once, for the new selection: it leaves the header, the body and the footer as they are, whatever the caller writes inline for `onLoadMore`, `onRetry`, `emptyState` and `loadingMessage`. A change between pointer and keyboard elsewhere on the page draws no header or cell, whether or not columns reorder. In a table that reorders rows, new rows still draw every row, since a row's drag handle reads the top-level rows. Measured in a production labs build, 200 rows of six columns: rendering the parent again went from 245 to 300 ms to 0.1 ms, and at 1,000 rows from 1.4 s to 0.1 ms.

Implementation: `src/components/table/table.tsx`, `src/utils/memoize-collection.tsx`, `src/components/table/table-tree.ts`, `src/components/table/use-column-layout.ts`, `src/components/table/use-header-model.tsx`, `src/components/table/table-column.tsx`
Verification: `src/components/table/table-memo.test.tsx`

### UIC-TABLE-7.7 - Stick to bottom

`stickToBottom` shall start the scroll area at its end and keep it there while rows are added at the end, rows change height or the area changes size, as long as the reader is at the end, as in a log. Scrolling up stops following; scrolling back to the end follows again. Mounting the scroll area afresh ([UIC-TABLE-7.3](#uic-table-73---virtualization)) follows again. A table shown by [pages](#uic-table-101---pages) ignores it. By default the table starts at its top.

Implementation: `src/components/table/use-stick-to-bottom.ts`, `src/components/table/table-scroll.tsx`
Verification: `src/components/table/table-stick-to-bottom.test.tsx`, `e2e/table-stick-to-bottom.spec.ts`

## UIC-TABLE-8 - Column layout

### UIC-TABLE-8.1 - Hiding columns

When a column has `allowsHiding`, the toolbar shall draw a columns menu (`ui-table__columns-menu`, a [Dropdown Menu](DROPDOWN-MENU.md) labelled by the provider's `columns` string) with one checkable item per such column, in display order, ticked while it is shown. Toggling an item hides or shows its column at once and the menu stays open. Hidden columns draw no header or cells; a column hidden by the layout that does not allow hiding stays hidden.

Implementation: `src/components/table/table-columns-menu.tsx`, `src/components/table/table-toolbar.tsx`, `src/components/table/use-column-layout.ts`, `src/core/strings/content.ts`
Verification: `src/components/table/use-column-layout.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-8.2 - Column layout

The order, the hidden columns and the resized widths shall form the column layout (`order`, a list of column ids, `hidden`, and `widths`, by column id). `columnLayout` controls it; otherwise the table owns it, starting from `defaultColumnLayout` or, once the caller lets go of `columnLayout`, from the last one it gave (the stored layout with a `persistKey`), and `onColumnLayoutChange` receives the whole layout after each change. Columns the order does not list follow the listed ones in their declared order.

Implementation: `src/components/table/use-column-layout.ts`, `src/components/table/table-columns.ts`
Verification: `src/components/table/use-column-layout.test.tsx`

### UIC-TABLE-8.3 - Persisted layout

With `persistKey`, the layout the table owns, widths included, shall be written through the provider's storage as one record under `persistKey` and restored when the table mounts again; unusable widths and unreadable stored data are ignored. Ids of columns the table does not have now draw nothing and are not in what `onColumnLayoutChange` reports, but a later change keeps them in the stored record, up to the last 200 of each list: their hidden state, their width, and their place in the order after the id they followed. A column that is absent for a while, such as one that depends on a permission, so comes back as the reader left it.

Implementation: `src/components/table/use-column-layout.ts`, `src/components/table/table-columns.ts`
Verification: `src/components/table/use-column-layout.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-8.4 - Moving columns by dragging

The label of a column with `allowsReordering` shall drag its column, and dropping it on the content of another column header (`ui-table__column-content`, which holds the label, the sort glyph and the filter button and which the stylesheet stretches over the header) places it before or after that column, by the half of the content under the pointer in reading order. Column drags use the shared item drag ([UIC-DRAG-INTERACTIONS-2.3](DRAG-INTERACTIONS.md#uic-drag-interactions-23---item-moves)) with a drag type of their own table, so a column lands only in its table and other drop targets read the column's name as text. While the column drags, its header publishes `data-dragging` and the header it would land beside publishes `data-drop-position` (`before` or `after`). Columns move only among those pinned to the same edge. A column drag never reaches the grid's row drag and drop, and never sorts.

Implementation: `src/components/table/use-column-drag.ts`, `src/components/table/use-column-reorder.ts`, `src/components/table/table-column.tsx`, `src/components/table/table-columns.ts`
Verification: `src/components/table/use-column-reorder.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-8.5 - Moving columns by keyboard

Alt+ArrowLeft and Alt+ArrowRight with focus on the header of a column with `allowsReordering`, outside a text control in the header, shall move it one column towards the start or the end of the line, mirrored in a right-to-left locale, and keep focus on its header. At the edge of its pinned group the keys are claimed and nothing moves. Reorderable headers publish `data-allows-reordering`. The moved column is announced as a row is (UIC-TABLE-5.3), with its position among the columns shown.

Implementation: `src/components/table/use-column-reorder.ts`, `src/components/table/table-columns.ts`, `src/utils/move-status.tsx`
Verification: `src/components/table/use-column-reorder.test.tsx`, `e2e/table.spec.ts`, `src/utils/move-status.test.tsx`

### UIC-TABLE-8.6 - Pinned columns

A column with `pin` (`start` or `end`) shall be drawn among the first or last columns, keeping their order, and stay at its edge while the scroll area scrolls sideways: its header, cells and summary cell publish `data-pinned` and the measured `--ui-table-pin-offset`, the width of the pinned columns between it and its edge, measured from the drawn header cells in a static table, from which the stylesheet makes it sticky. The selection column pins with the start columns and the actions column with the end columns. Offsets follow every drawn width, live during a resize and as the container's CSS sizing changes. The header cells are watched once while the columns and their pins stay the same, not again on every render. A virtualized table positions every cell itself and pins nothing. Column ids are keys like any other: an id such as `__proto__`, `constructor` or `valueOf` keeps its pin, offset, width and filter.

Implementation: `src/components/table/table-columns.ts`, `src/components/table/use-pinned-offsets.ts`, `src/components/table/table-header.tsx`, `src/components/table/table-structure.ts`, `src/components/table/table-column.tsx`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`
Verification: `src/components/table/use-pinned-offsets.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-8.7 - Column groups

`columnGroups` (an id, a header and the ids of its columns each) shall draw a row of group headers above the column headers: one `ui-table__column-group` header cell (`scope="colgroup"`) spanning each run of neighbouring drawn columns of one group, and a cell hidden from assistive technology over ungrouped columns and the selection and actions columns, which publishes `data-ungrouped`. A group whose columns are moved apart draws over each run. The grid then lists React Aria's column widths as column tracks first, so the fixed table layout takes them rather than the group row's. A virtualized table draws the same row with the same hooks, one row height tall: its layout lowers the column headers and the rows below them by that height, and each group cell, a `columnheader` with `aria-colindex` and `aria-colspan`, sits over its columns' widths.

Implementation: `src/components/table/table-header.tsx`, `src/components/table/table-group-header.tsx`, `src/components/table/table-virtualizer.tsx`, `src/components/table/table.tsx`, `src/components/table/table-columns.ts`
Verification: `src/components/table/table-header.test.tsx`, `e2e/table.spec.ts`, `e2e/table-virtualized.spec.ts`

### UIC-TABLE-8.8 - Layout helpers

The table shall arrange columns with small pure functions: the layout's order puts listed columns first and the others after in declared order; arranging drops hidden columns and puts start-pinned columns first and end-pinned columns last; a move lands a column before or after another of the same pinned group and is refused across groups; a step moves a column one drawn column along within its pinned group; a stored layout keeps only lists of known ids, each once; and group cells cover runs of one group, merging the gaps between them.

Implementation: `src/components/table/table-columns.ts`
Verification: `src/components/table/table-columns.test.ts`

## UIC-TABLE-9 - Nested and detail rows

### UIC-TABLE-9.1 - Nested rows

With `getChildRows`, each row's child rows shall be drawn under it while it is expanded, through React Aria's expandable rows: the grid becomes a `treegrid`, rows carry `aria-level` and, with children, `aria-expanded`, and ArrowRight and ArrowLeft on a focused row expand and collapse it. The tree column (the column whose id is `treeColumn` when it is drawn, else the first drawn data column) holds an expand button (`ui-table__expand`, React Aria's `chevron` slot, which names it `Expand <row>` or `Collapse <row>`, drawing the expand toggle's chevron) for rows with children and a spacer (`ui-table__expand-spacer`) for the others, and its cells publish the measured `--ui-table-level` from 1. A row header cell that holds an expand button or a drag handle beside its column's plain value takes that value as its `aria-label`, and a group's cell its heading and count, so the row, its checkbox and those controls are named after the text alone. `expandedKeys` (controlled) or `defaultExpandedKeys` choose the expanded rows, and `onExpandedChange` receives the expanded keys after each change.

Implementation: `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/use-table-grid.ts`, `src/components/table/table-tree.ts`
Verification: `src/components/table/table-row.test.tsx`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`, `src/components/table/table-aria-keys.test.ts`

### UIC-TABLE-9.2 - Detail rows

`renderRowDetail(row)` shall make each row with content expandable, drawing that content in a full-width detail row (`ui-table__detail-row`, whose `ui-table__detail-cell` spans every column) under the row while it is expanded, before its child rows. A detail row is named by its spanning cell, like the notice row ([UIC-TABLE-6.1](#uic-table-61---notice-row)). It can take focus, so its controls stay reachable, but it is never selected, dragged or passed to `onRowAction`.

Implementation: `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/table-spanning-row.tsx`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table-row.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-9.3 - Sorting and filtering nested rows

The table shall sort child rows among their siblings with the table's sort, and keep a row while it, or any row nested under it, passes the filter, keeping only its child rows that pass. Building, filtering and sorting nested row data shall preserve reading order without depending on the JavaScript call-stack depth.

Implementation: `src/components/table/table-tree.ts`, `src/components/table/use-table-rows.ts`, `src/utils/map-tree.ts`
Verification: `src/components/table/table-tree.test.ts`, `src/components/table/table-row.test.tsx`, `src/utils/map-tree.test.ts`

## UIC-TABLE-10 - Pagination

### UIC-TABLE-10.1 - Pages

`pagination` shall show the top-level rows one page of `pageSize` at a time, after filtering and sorting, under a [Pagination](PAGINATION.md) (`ui-table__pagination`) named by the provider string `paginationOf` from the table's `aria-label`. `page` controls the page, else the table owns it starting at `defaultPage`, and `onPageChange` receives each page the reader moves to. A page beyond the last shows the last.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/table.tsx`, `src/core/strings/content.ts`
Verification: `src/components/table/use-table-rows.test.tsx`

### UIC-TABLE-10.2 - Pages from the caller

With `pagination.rowCount`, `rows` supplies the current page and `rowCount` supplies the total used to count pages. Pagination does not slice `rows` again. Sort and filter ownership still follows [UIC-TABLE-2](#uic-table-2---sorting-and-filtering). For a server that sorts or filters across pages, pass the corresponding controlled props so the table leaves those operations to the caller.

Implementation: `src/components/table/use-table-rows.ts`
Verification: `src/components/table/use-table-rows.test.tsx`

### UIC-TABLE-10.3 - Back to the first page

A change of the sort or the filter through the table's controls shall return the table to the first page, through `onPageChange(1)` when the caller controls the page.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/use-table-sort.ts`
Verification: `src/components/table/use-table-rows.test.tsx`

## UIC-TABLE-11 - Editing

### UIC-TABLE-11.1 - Opening an editor

A cell of a column with `allowsEditing` in an enabled row (UIC-TABLE-11.4) shall open its editor on F2 or Enter, pressed without a modifier key while the cell has focus, or on a double click on the cell outside its controls (a double click on a button or link in the cell is the control's), and publish `data-editing` while it is open. The repeats of a key held down open nothing, so an Enter held a moment too long saves the cell and leaves it closed. One cell is edited at a time. While the editor is open the grid's arrow-key navigation and type-ahead are off, so the editor keeps its keys. Opening or closing an editor renders the cell that opens and the cell that closes and no other row: each cell reads whether it is the edited cell from a store, so the model every row renders from keeps its identity. Measured in jsdom, 3,000 virtualized rows of six columns: opening went from 572 to 213 ms and closing from 472 to 186 ms, with no row rendered again where every row was.

Implementation: `src/components/table/use-cell-editing.ts`, `src/components/table/use-table-model.ts`, `src/components/table/table-row.tsx`, `src/components/table/table-data-cell.tsx`, `src/components/table/table-cell-editor.tsx`
Verification: `src/components/table/use-cell-editing.test.tsx`, `src/components/table/table-editing-renders.test.tsx`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`

### UIC-TABLE-11.2 - Default editor

Without `renderEditor` the editor shall be a text input (`ui-table__editor`) named by the column's name, holding the cell's text and focused. Enter commits; focus leaving it commits; Escape cancels. A commit calls `onCellsChange([{ row, columnId, value }])`, the one callback for every change of cell values (UIC-TABLE-14), whose answer may refuse it (UIC-TABLE-17.4), with the text, or a number when the cell held a number and the text is a decimal number (a sign, digits and a fraction) no larger than `Number.MAX_SAFE_INTEGER`, as the provider's locale writes it: in a locale whose decimal sign is not the dot, `1,5` and `1.234,5` are numbers, and plain text such as `1.5` that the locale's grouping cannot mean still reads as one; digits of every script and every minus sign count. Hexadecimal, binary, octal and exponent forms, and larger integers, stay text so no digit is lost. The input starts with the number in the locale's decimal sign and digits, ungrouped (`2,5`), or in plain form for a column with `parseValue`, `true` or `false` for a boolean, the ISO string for a date, and nothing for an empty cell; a commit whose text is still that starting text reads as the cell's own value, with its type. Until the reader edits the text, the input follows the latest value of the cell, including a host update with focus still in the input. An edited draft keeps its local text across updates. A commit or a focus loss whose value is the one the cell already holds (the same value, or a date of the same instant) closes the editor as a cancel does and reports nothing, so opening an editor and leaving it writes nothing. After Enter or Escape focus returns to the cell. An Enter or Escape that an input method composition owns (pressed while it composes, or the Enter reported with key code 229 as it ends) is left to the input method and neither commits nor cancels, in the default editor and in a custom one. The table never changes its rows itself.

Implementation: `src/components/table/table-cell-editor.tsx`, `src/components/table/use-cell-editing.ts`, `src/utils/is-composing-key.ts`
Verification: `src/components/table/use-cell-editing.test.tsx`, `src/components/table/table-cell-writes.test.ts`, `src/utils/is-composing-key.test.ts`, `e2e/table.spec.ts`

### UIC-TABLE-11.3 - Custom editors

`renderEditor(row, editor)` shall draw the cell's editor instead, given the cell's `value`, the column's `label`, `commit(value)` and `cancel()`. `commit` checks the value with the column's `validateValue`, as the default editor does: a message refuses it, editing stays open and `commit` returns the message for the editor to show; otherwise it ends editing like the default editor's commit and returns `null`; Escape inside it cancels, unless the editor's own control handled that Escape (`preventDefault`, such as closing its own popover): then the edit stays open. The callbacks belong to one opening. After it closes, late commits and cancellations skip validation and leave focus, edits and subsequent openings alone, even on the same cell. Focus returns to the cell when the edit ends, unless it has moved elsewhere; focus in an element the editor drew outside the cell, such as its popup in a portal, counts as still in the editor, so a commit made there returns focus to the cell once the editor has left.

Implementation: `src/components/table/table-cell-editor.tsx`, `src/components/table/use-cell-editing.ts`
Verification: `src/components/table/use-cell-editing.test.tsx`

### UIC-TABLE-11.4 - Disabled rows

A row in `disabledKeys` shall never be edited: F2, Enter and a double click open no editor on its cells, whatever their column's `allowsEditing`, and no commit, focus loss or custom editor reports an edit for it. A row that becomes disabled while one of its cells is being edited closes the editor, discarding its draft without an edit, and focus returns to the cell.

Implementation: `src/components/table/use-cell-editing.ts`
Verification: `src/components/table/use-cell-editing.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-11.5 - Revoked edits

An open editor whose row leaves the presented rows (removed, filtered out, paged away or collapsed under a group) or whose column stops allowing edits or is hidden shall close the same way: it discards its draft without reporting an edit, and focus it held moves to the cell when it is still drawn, else to the cell's row, else to the grid. Any cell can then open an editor, and the row or column coming back does not reopen the closed one.

Implementation: `src/components/table/use-cell-editing.ts`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/use-cell-editing.test.tsx`

## UIC-TABLE-12 - Summary and loading more

### UIC-TABLE-12.1 - Summary row

When a drawn column has `renderFooter`, a summary row shall follow the rows in React Aria's table footer (`ui-table__footer`, `ui-table__footer-row`): one `ui-table__footer-cell` per column with the column's kind, alignment, id and pin hooks, holding `renderFooter(rows)` from every row the table presents across pages, and empty under the other columns. The row can take focus but is never selected, dragged or passed to `onRowAction`, takes no position among nested rows (`aria-posinset`, `aria-setsize`), and a notice hides it. A virtualized table keeps the summary row in the document wherever it is scrolled, so its row group always holds the row, and numbers it among the grid's rows from the end: the footer rows are the grid's last, so `aria-rowindex` of the last one is the grid's `aria-rowcount`, wherever the table is scrolled. The row is named by the provider string `summary`, whichever column has a footer or is a row header. In the reference stylesheet a summary cell is no taller than its row, virtualized or not, so its focus ring shows on every side.

Implementation: `src/components/table/table-footer.tsx`, `src/components/table/table.tsx`, `src/components/table/table-virtualizer.tsx`, `src/core/strings/content.ts`
Verification: `src/components/table/table-footer.test.tsx`, `e2e/table.spec.ts`, `e2e/table-virtualized.spec.ts`

### UIC-TABLE-12.2 - Loading more

`onLoadMore` shall be called when the end of the rows scrolls into the scroll area's view while `loadingState` is unset, through React Aria's `TableLoadMoreItem` after the rows (`ui-table__loader`), virtualized or not. While `loadingState` is `loadingMore`, the loader row shows the library's loading `EmptyState` (a polite status) reading `loadingMessage` as given, text or other content, the provider's `loading` string by default, below the rows it keeps, so a table announces the same message whether it loads its first rows or more of them. A table with no rows follows [UIC-COLLECTIONS-1.2](COLLECTIONS.md#uic-collections-12---loading-more-inside-a-collection): while `loadingState` is `loadingMore` the loader row stands alone in place of the empty notice, and with `onLoadMore` and no loading state the empty notice row is followed by the loader, so an empty first page with more to fetch still asks for it.

Implementation: `src/components/table/table-body.tsx`
Verification: `src/components/table/table-body.test.tsx`, `e2e/table.spec.ts`

## UIC-TABLE-13 - Row groups

### UIC-TABLE-13.1 - Grouping

`groupBy` shall draw the rows of the current page, once filtered and sorted, under group header rows: one per value of its first entry, holding the groups of its next entry, and so on. An entry is a column id, grouping by the column's values (a hidden column included), or a computed grouping (`id`, `label`, `getValue(row)` and optionally `compareValues(left, right)`, which orders its groups in place of their values, as for groups identified by an id but ordered by the caller); unknown column ids are skipped. Rows keep their order inside a group, so the table's sort orders them. Values group by kind as well as value, so the number `1`, the text `"1"`, `true` and `"true"` make four groups; all empty values (absent, null, empty text or an invalid date) make one group, and dates make one group per day, the day in the provider's time zone the date filter reads (a year outside 1 to 9999 groups by its UTC day in ISO 8601's expanded form). Groups are ordered by value as the sort orders them (text, then numbers, booleans and dates by value), descending when the table sorts their column descending and ascending otherwise, values that order alike by number first, then boolean and date, with the group of empty values last. Each group has a key unique in the table, the path of grouping ids and values under `ui-table-group:` (`ui-table-group:kind=Fruit/city=Oslo`), and the grid becomes a `treegrid` whose group rows and rows carry `aria-level`. Nested rows stay under their row.

Generated group keys shall escape `%`, `/`, `=` and `:` inside grouping ids and values. Text and empty values use the plain escaped value; numbers, booleans and dates always append `:number`, `:boolean` and `:date` respectively. Each nested path starts with its actual assigned parent key, including any type marker and collision suffix. Keys stay stable across peer insertion or removal, group sorting and source row reordering while the reserved source-row-ID set is unchanged. They avoid every source row id and every other generated group key; a collision receives the first unused numeric suffix. Adding or removing a source row id equal to a generated candidate can change that suffix. Filtering and client paging reserve every supplied source row id, including descendants, even when not drawn. Treat group keys as opaque values from `renderGroupLabel(group)`, since a group and a similarly named data row expand and collapse independently.

Implementation: `src/components/table/table-groups.ts`, `src/components/table/use-table-grouping.ts`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table-group-row.test.tsx`, `src/components/table/table-groups.test.ts`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`

### UIC-TABLE-13.2 - Group header rows

A group header row (`ui-table__group-row`) shall draw one cell per column: after an empty selection cell, a `ui-table__group-cell` under the first data column, with its id and pin hooks and the measured `--ui-table-level` of its group, from which the label may spill over the empty cells beside it. It holds React Aria's expand button (`ui-table__expand`), the label (`ui-table__group-label`): `renderGroupLabel(group)`, else the provider's `groupHeading` from the grouping's name and the group's value (the provider's `emptyValue` for empty values, a date as its day in the provider's time zone and locale with `dateStyle: 'medium'`, a number in the provider's number format, never the group key's text), and the number of rows (`ui-table__group-count`) in the provider locale, hidden from assistive technology, which reads the provider's `itemCount` instead. The row's text value is the heading with its count, and the row is named by its label and the count's words, whichever columns are row headers. A group row can take focus but is never selected, dragged or passed to `onRowAction`, and grouping suppresses data-row handles and reordering unless the caller opts into UIC-TABLE-5.7.

Implementation: `src/components/table/table-group-row.tsx`, `src/components/table/use-table-grid.ts`, `src/core/strings/table.ts`
Verification: `src/components/table/table-group-row.test.tsx`, `e2e/table.spec.ts`

### UIC-TABLE-13.3 - Aggregates

The `aggregate` of a column after the first shall fill its cell in each group header row (`ui-table__aggregate-cell`, with the column's kind, alignment, id and pin hooks) from the group's rows: `count` counts the values that are not empty, `sum`, `min` and `max` take the finite numbers and show nothing without any, each formatted for the provider locale; a function returns the cell's content. The selection and actions columns get empty aggregate cells.

Implementation: `src/components/table/table-group-row.tsx`, `src/components/table/table-groups.ts`
Verification: `src/components/table/table-group-row.test.tsx`, `src/components/table/table-groups.test.ts`, `e2e/table.spec.ts`

### UIC-TABLE-13.4 - Collapsing groups

Groups shall be expanded until collapsed: the expand button, or ArrowLeft and ArrowRight on a focused group row, collapses and expands it. `collapsedGroups` (controlled) or `defaultCollapsedGroups` name the collapsed group keys, and `onCollapsedGroupsChange` receives them after each change, keeping the keys of groups not drawn now, such as those of another page. Expanding nested rows still reports only through `onExpandedChange`. Collapse state shall stay with its logical typed group across peer insertion or removal, filtering, paging and group sorting; equal-looking groups of other kinds and their nested groups remain independent. Groups work in a virtualized table.

Implementation: `src/components/table/use-table-expansion.ts`, `src/components/table/use-table-grouping.ts`, `src/components/table/table-group-row.tsx`
Verification: `src/components/table/table-group-row.test.tsx`, `e2e/table.spec.ts`, `src/components/table/table-key-identity.test.tsx`

### UIC-TABLE-13.5 - Grouping helpers

The table shall group with small pure functions: resolving `groupBy` against the columns and the sort, grouping nodes level by level under unique keys with empty values last, listing group keys, listing the rows a reader sees inside expanded groups and rows, and computing the built-in aggregates.

Built-in aggregates shall handle groups larger than the runtime limit on function arguments, retaining the same finite-number and empty-value rules.

Collecting visible rows and group keys shall preserve reading order without call-stack depth limits or repeatedly copying descendant arrays.

Implementation: `src/utils/summarize-numbers.ts`, `src/components/table/table-groups.ts`
Verification: `src/components/table/table-groups.test.ts`

## UIC-TABLE-14 - Value parsing and text utilities

### UIC-TABLE-14.1 - Cell selection

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.2 - Copying

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.3 - Pasting

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.4 - Clearing

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.5 - Filling

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.6 - Typing and moving

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-14.7 - Reading and checking values

A column's `parseValue(text, row)` shall read typed text as the cell's value; without it the text stays text, or becomes a number when the cell holds a number and the text reads as one by the default editor's rule (UIC-TABLE-11.2). Its `validateValue(value, row)` returns a message that refuses the value. A refused value in the default editor keeps it open, marks the input `aria-invalid` and `data-invalid`, and shows the message in a `ui-table__editor-message` alert; leaving the editor then drops the text.

Implementation: `src/components/table/table-cell-writes.ts`, `src/components/table/table-cell-editor.tsx`
Verification: `src/components/table/table-cell-writes.test.ts`

### UIC-TABLE-14.8 - Cell helpers

Withdrawn. See [host-owned workflows](#host-owned-workflows).

## UIC-TABLE-15 - Host selection workflows

### UIC-TABLE-15.1 - Selection bar

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-15.2 - Bulk edit

Withdrawn. See [host-owned workflows](#host-owned-workflows).

## UIC-TABLE-16 - CSV utilities

### UIC-TABLE-16.1 - Comma-separated values

`formatCsv(rows, options)` shall join cells with a delimiter (`,` by default, any one character other than a quote or a line break, else it throws) and rows with Windows line breaks, as RFC 4180 does, with no final line break and no byte order mark. A cell holding the delimiter, a quote or a line break is wrapped in quotes with its quotes doubled. Unless `escapeFormulas` is false, text a spreadsheet would read as a formula, starting with `=`, `+`, `-`, `@` (or the full-width `＝`, `＋`, `－`, `＠`, which spreadsheets in some languages read alike), a tab, a line feed or a carriage return, is prefixed with an apostrophe, except a plain decimal number such as `-12.5`. The guard covers the start of a cell only: a spreadsheet that splits the file by another character than the delimiter, as those of many languages split by `;`, may make a cell of its own of what follows that character inside a cell, and read it as a formula. A host that writes for such readers passes `delimiter: ';'`. `CSV_BYTE_ORDER_MARK` is the UTF-8 byte order mark a file may start with.

Implementation: `src/utils/csv.ts`
Verification: `src/utils/csv.test.ts`

### UIC-TABLE-16.2 - Table CSV

`formatTableCsv({ rows, columns, delimiter, escapeFormulas })` shall write the rows in order under a header row of the columns' accessible names (`textValue`, else a text header, else the id). Each cell is the column's `getExportText(row)`, else its value (`getValue`, else the row's property) as plain text: numbers and booleans as `String` writes them whatever the locale, dates in ISO 8601, nothing as empty text. Rendered cell content is never read. Locale formatting is the column's own, through `getExportText`. The rows and columns are read, never changed.

Implementation: `src/components/table/table-export.ts`, `src/utils/csv.ts`
Verification: `src/components/table/table-export.test.ts`

### UIC-TABLE-16.3 - Export menu

Withdrawn. See [host-owned workflows](#host-owned-workflows).

### UIC-TABLE-16.4 - Partial rows and the file

Withdrawn. See [host-owned workflows](#host-owned-workflows).

## UIC-TABLE-17 - Edit history

### UIC-TABLE-17.1 - Entries

`useTableEditHistory({ limit, resetKey })` shall return a bounded edit history (`TableEditHistory`) for a table's `editHistory`. Each report the table makes of changed cells becomes one entry of `TableCellChange`s (`rowId`, `columnId`, `before`, `after`): a committed edit. Edits the column refuses never reach a report, and a cell whose value stays the same is left out, so they record nothing. `undo` reports the latest entry's `before` values through `onCellsChange` in one batch and moves it to the redo entries; `redo` reports its `after` values the same way and moves it back. The table never changes its rows itself. `canUndo` and `canRedo` say whether an entry waits, for the host's toolbar buttons. Recording an entry forgets the undone ones. The table builds the index of rows for undo and redo only while it has an attached history. A table with no history performs no extra walk of the rows for that index.

Implementation: `src/components/table/table-edit-history.ts`, `src/components/table/use-recorded-edits.ts`, `src/components/table/use-table-grid.ts`
Verification: `src/components/table/table-edit-history.test.tsx`, `src/components/table/table-server.test.tsx`, `e2e/table-data.spec.ts`

### UIC-TABLE-17.2 - Keys

On a table with `editHistory`, Control or Command with Z shall undo, and with Shift+Z, or Control or Command with Y, redo, except a key whose default a handler already prevented, a key in a field, an open cell editor or editable content, which keeps its own history, and a key an input method composition owns. On a non-Latin layout, the keys in the Z and Y keys' places do ([UIC-SHORTCUT-1.8](SHORTCUT.md)).

Implementation: `src/components/table/use-recorded-edits.ts`, `src/utils/is-editable-target.ts`, `src/utils/is-composing-key.ts`
Verification: `src/components/table/table-edit-history.test.tsx`, `e2e/table-data.spec.ts`

### UIC-TABLE-17.3 - Rebasing on the host's rows

An entry shall find its cells by row id and column id among the table's current rows, nested ones included, whatever their order, page or filter, and apply only the cells whose row is still there and enabled, whose column still takes writes (it allows editing), and that still hold the value the entry left (`after` to undo, `before` to redo), so a change made elsewhere since is never overwritten. While the host has yet to put a value the table reported into `rows`, as when it saves first, the cell counts as holding the last value reported, until the rows hold it or another value arrives: undo pressed before an edit lands reverts that edit, and several undos in a row revert several entries. The applied part moves to the other side; an entry none of whose cells apply is dropped, and the step moves on to the next one. `limit` (100 by default) keeps the latest entries, the oldest going first, and a change of `resetKey`, such as replacing the dataset, or `clear()` forgets every entry. A numeric reset key keeps the same history across renders for `NaN` and treats both signs of zero as the same key. `canUndo` counts entries, not whether they still apply.

Implementation: `src/components/table/table-edit-history.ts`, `src/components/table/use-recorded-edits.ts`, `src/components/table/reported-cells.ts`
Verification: `src/components/table/table-edit-history.test.tsx`

### UIC-TABLE-17.4 - Edits the host refuses

`onCellsChange` may answer `false`, or a promise of it, to refuse the whole batch it was given (`TableEditAnswer`); any other answer accepts it, and a rejected promise is the host's to handle and refuses nothing: the table reports nothing for it, so a host that handles it raises no `unhandledrejection`. The cells keep showing what `rows` hold. A batch refused at once records nothing and leaves the undone entries. A batch whose answer is a promise is recorded at once and taken out of the history when the promise refuses it: the next change of the same cell then starts from the value the cell had before the refused one, so undo never reports a refused value. When the host refuses an undo or a redo, that entry is dropped and the step ends there; the next press takes the entry after it.

Implementation: `src/components/table/table-edit-refusal.ts`, `src/components/table/table-edit-history.ts`, `src/components/table/use-recorded-edits.ts`, `src/components/table/reported-cells.ts`
Verification: `src/components/table/table-edit-refusal.test.tsx`, `e2e/table-data.spec.ts`

## UIC-TABLE-18 - Pinned rows

### UIC-TABLE-18.1 - Pinning rows

`pinnedRows` (`{ top, bottom }`, lists of row ids) shall draw the top-level rows it names, in each list's order, as the first and last rows of the body, once each: a row named at both edges stays at the top, and an id that names no top-level row, a nested row included, is skipped. A pinned row publishes `data-pinned` (`top` or `bottom`) and stays the same collection item, so its identity, focus and selection follow its id like any row's.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/use-table-grid.ts`, `src/components/table/table-row.tsx`, `src/components/table/table-tree.ts`
Verification: `src/components/table/table-pinned-rows.test.tsx`, `e2e/table-data.spec.ts`

### UIC-TABLE-18.2 - Outside the presented rows

Pinned rows shall stand outside filtering, sorting, paging and grouping: the search box and column filters never hide them, the sort never moves them, they show on every page without counting towards `pageSize` or the page count, and they sit outside every group. A caller that filters or pages `rows` itself keeps the pinned rows in `rows` to show them. A pinned row draws without its child rows and its detail row. The table is empty, and shows its empty notice, only when no row is pinned or presented. Select all and the summary include pinned rows. Edit history finds them by id.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/use-table-grid.ts`, `src/components/table/table-row.tsx`
Verification: `src/components/table/table-pinned-rows.test.tsx`

### UIC-TABLE-18.3 - Interaction

A pinned row shall select, edit and report its row action like any row, and its pinned columns stay at their edges. Row reordering never moves a pinned row: its drag handle is disabled, Alt+Arrow keys leave it in place, and a drop beside it is refused, since the moves the table reports are among the page's other rows.

Implementation: `src/components/table/use-table-rows.ts`, `src/components/table/use-table-reorder.tsx`
Verification: `src/components/table/table-pinned-rows.test.tsx`, `e2e/table-data.spec.ts`

### UIC-TABLE-18.4 - Sticking

In a static table each pinned row shall publish the measured `--ui-table-row-offset`: its distance from its edge of the scroll area, the height of the header (top) or the summary (bottom) when `stickyHeader` keeps it in view, plus the heights of the rows pinned between it and that edge, measured again as any of them changes size; one observer in the header measures all pinned rows together and watches each once while it stays pinned, not again on every render. The reference stylesheet makes pinned rows sticky at that offset, over the rows that scroll beneath them, with an opaque background; the scroll area's height must be bounded for them to stick. A virtualized table, which positions every row itself, draws pinned rows first and last but pins nothing, as with pinned columns (UIC-TABLE-8.6).

Implementation: `src/components/table/table-pinned-rows-probe.tsx`, `src/components/table/table-row.tsx`, `labs/reference/table.css`
Verification: `src/components/table/table-pinned-rows.test.tsx`, `e2e/table-data.spec.ts`

## UIC-TABLE-19 - Revealing rows by id

### UIC-TABLE-19.1 - Table handle

`handleRef` shall receive a `TableHandle` ([UIC-COLLECTIONS-1.6](COLLECTIONS.md#uic-collections-16---revealing-items-by-key)) whose `revealKey(id, options)` scrolls the row with that id into view with the nearest scroll, leaving focus where it is, and whose `focusKey(id, options)` also focuses it. With `columnId`, they reveal or focus that data column's cell (the cell whose `data-column` is the id) instead; a hidden column falls back to the row. Both resolve `{ found: true }` once the row is in view. Ids keep their type, so `1` and `"1"` reveal different rows, and the browser's nearest scroll follows the writing direction, so right-to-left tables scroll as the reader expects. The handle is separate from `ref`, which keeps the root element.

A row pinned at either edge shall reveal and focus from every page where the table presents it, even while the virtualizer has yet to draw it. A successful lookup of a row on the current page shall reuse keys from the latest presented body and call no source row child accessor again. The lookup shall use only the rows and cells owned by the table, even when a nested table reuses a row or column id.

Implementation: `src/components/table/table-reveal.ts`, `src/components/table/use-table-grid.ts`, `src/utils/use-collection-handle.ts`, `labs/src/table-reveal-cases.tsx`
Verification: `src/components/table/table-reveal.test.tsx`, `e2e/table-reveal.spec.ts`

### UIC-TABLE-19.2 - Rows the table does not show

A row the table does not show shall resolve `{ found: false, reason }`: `missing` when no row or nested row has the id, `filtered` when the table's filter hides it, `paged` when it is on another page, and `collapsed` when a collapsed parent row or row group holds it, or a pinned row, which is drawn without its nested rows. The handle never expands, filters, pages or asks for more rows; the caller does that and reveals again.

Implementation: `src/components/table/table-reveal.ts`
Verification: `src/components/table/table-reveal.test.tsx`

### UIC-TABLE-19.3 - Virtualized rows

A virtualized table shall reveal a row it has not drawn: it scrolls its scroll area (`ui-table__scroll`) to the row's place in React Aria's layout, waits up to eight frames of the table's own window for the row to be drawn, each wait cut short after 100 ms because a hidden page draws no frames, then reveals it as above. A table without a bounded height, which grows to its rows, scrolls the nearest scroller around it, or the page, to that place instead. A row the table shows but could not draw in those frames, as in a hidden panel, resolves `not-drawn`, never `missing`. Rows replaced while it waits are read again, so a row that is gone resolves with its new reason. A table that unmounts cancels its pending frame and timeout and resolves `unmounted`.

Implementation: `src/utils/use-collection-handle.ts`, `src/components/table/table-virtualizer.tsx`
Verification: `src/components/table/table-reveal.test.tsx`, `e2e/table-reveal.spec.ts`

## UIC-TABLE-20 - Context menu

### UIC-TABLE-20.1 - One menu for the table

`menu(row)` shall give the table one [Context Menu](CONTEXT-MENU.md) of the entries it returns for the row the menu opens on, or for `null` outside the rows. A secondary click or a long touch anywhere on the grid opens it at the pointer: on a cell or row, the header, a notice, the summary or the space below the rows. Its entries are those of the row it opened on, whatever the pointer does then, and opening it selects nothing. `onMenuAction(key, row)` receives the chosen entry and that row. Where `menu` returns no entries, and in a table without `menu`, the browser keeps its own menu; a text field inside, such as a cell editor, keeps it too.

Implementation: `src/components/table/table-menu.tsx`, `src/components/table/table-scroll.tsx`, `src/components/table/table.tsx`
Verification: `src/components/table/table-menu.test.tsx`, `e2e/table-menu.spec.ts`

### UIC-TABLE-20.2 - Keys and focus

Shift+F10 and the Context Menu key shall open the menu below the row or cell that has the focus, for its row, and closing it gives that row or cell the focus back. The menu closes when the row it opened on leaves the table.

Implementation: `src/components/table/table-menu.tsx`
Verification: `src/components/table/table-menu.test.tsx`, `e2e/table-menu.spec.ts`

## Hooks

| Hook                             | Kind      | Values                          | Description                                                                                               |
| -------------------------------- | --------- | ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `ui-table`                       | root      | `table-container`               | The element holding the toolbar, the scroll area and the page navigation.                                 |
| `ui-table__toolbar`              | slot      |                                 | The optional search field and columns menu above the grid.                                                |
| `ui-table__filter`               | slot      |                                 | The search field of a filterable table.                                                                   |
| `ui-table__filter-icon`          | slot      |                                 | The search field's leading glyph (also `ui-icon`).                                                        |
| `ui-table__filter-input`         | slot      |                                 | The search field's input.                                                                                 |
| `ui-table__filter-clear`         | slot      |                                 | The search field's clear button.                                                                          |
| `ui-table__columns-menu`         | slot      |                                 | The columns menu's trigger (also `ui-dropdown-menu`).                                                     |
| `ui-table__scroll`               | slot      |                                 | React Aria's resizable container; the scroll area.                                                        |
| `ui-table__grid`                 | slot      | `table`                         | The grid (`<table>`, or a `div` when virtualized).                                                        |
| `ui-table__header`               | slot      | `table-header`                  | The header row group.                                                                                     |
| `ui-table__column-group`         | slot      |                                 | A group header cell, or a gap over ungrouped columns.                                                     |
| `ui-table__column`               | slot      | `table-head`                    | One column header.                                                                                        |
| `ui-table__column-content`       | slot      |                                 | A data column header's label, sort glyph and filter; it takes dropped columns.                            |
| `ui-table__column-label`         | slot      |                                 | A column header's content; it drags a reorderable column.                                                 |
| `ui-table__sort-icon`            | slot      |                                 | A sortable header's sort glyph (also `ui-icon`).                                                          |
| `ui-table__column-filter`        | slot      |                                 | A filterable header's filter button (also `ui-button`).                                                   |
| `ui-table__column-filter-dialog` | slot      |                                 | A column filter's anchored dialog (also `ui-dialog`).                                                     |
| `ui-table__resizer`              | slot      |                                 | A resizable column's resizer.                                                                             |
| `ui-table__body`                 | slot      | `table-body`                    | The body row group.                                                                                       |
| `ui-table__row`                  | slot      | `table-row`                     | One data row; it also carries the caller's `getRowAttributes`.                                            |
| `ui-table__cell`                 | slot      | `table-cell`                    | One data row cell.                                                                                        |
| `ui-table__expand`               | slot      |                                 | A row's expand button in the tree column (also `ui-icon` inside).                                         |
| `ui-table__expand-spacer`        | slot      |                                 | Holds the expand button's place on a row without nested rows.                                             |
| `ui-table__editor`               | slot      |                                 | The default cell editor's input.                                                                          |
| `ui-table__editor-message`       | slot      |                                 | The default editor's message for a refused value (`role="alert"`).                                        |
| `ui-table__detail-row`           | slot      |                                 | A full-width row holding a row's detail.                                                                  |
| `ui-table__detail-cell`          | slot      |                                 | The detail row's spanning cell.                                                                           |
| `ui-table__group-row`            | slot      |                                 | A group header row.                                                                                       |
| `ui-table__group-cell`           | slot      |                                 | A group header's first data cell: expand button, label and count.                                         |
| `ui-table__group-label`          | slot      |                                 | A group header's label.                                                                                   |
| `ui-table__group-count`          | slot      |                                 | A group header's number of rows.                                                                          |
| `ui-table__aggregate-cell`       | slot      |                                 | A group header's cell under a column: its aggregate, or empty.                                            |
| `ui-table__checkbox`             | slot      |                                 | A selection checkbox (`<label>` around a visually hidden input).                                          |
| `ui-table__checkbox-box`         | slot      |                                 | The checkbox's box, holding the check or minus glyph.                                                     |
| `ui-table__drag-handle`          | slot      |                                 | A row's drag handle (also `ui-drag-handle`).                                                              |
| `ui-table__drag-preview`         | slot      |                                 | The custom image that follows the pointer during a row drag.                                              |
| `ui-table__drop-indicator`       | slot      |                                 | The row marking a drop position while dragging.                                                           |
| `ui-table__state-row`            | slot      |                                 | The full-width notice row.                                                                                |
| `ui-table__state-cell`           | slot      |                                 | The notice row's spanning cell.                                                                           |
| `ui-table__loader`               | slot      |                                 | The loading row after the rows while more load.                                                           |
| `ui-table__footer`               | slot      | `table-footer`                  | The summary row group (React Aria's table footer).                                                        |
| `ui-table__footer-row`           | slot      |                                 | The summary row.                                                                                          |
| `ui-table__footer-cell`          | slot      |                                 | One summary cell.                                                                                         |
| `ui-table__action-row`           | slot      |                                 | The final nonselectable ordinary-content row.                                                             |
| `ui-table__action-cell`          | slot      |                                 | Its full-width content cell.                                                                              |
| `ui-table__pagination`           | slot      |                                 | The page navigation under a paginated grid (also `ui-pagination`).                                        |
| `data-size`                      | attribute | `sm`, `md`                      | Row height, on the root.                                                                                  |
| `data-kind`                      | attribute | `data`, `selection`, `actions`  | What a column header, cell or summary cell holds.                                                         |
| `data-align`                     | attribute | `start`, `center`, `end`        | A data column's alignment, on its header and cells.                                                       |
| `data-column`                    | attribute |                                 | A data column's id, on its header and cells.                                                              |
| `data-sizing`                    | attribute | `content`, `flex`, `fixed`      | The effective sizing mode of a data column header.                                                        |
| `data-pinned`                    | attribute | `start`, `end`, `top`, `bottom` | The edge a pinned column's header and cells (`start`, `end`), or a pinned row (`top`, `bottom`), stay at. |
| `data-wrap`                      | attribute | `nowrap`, `wrap`, `anywhere`    | How a data column's cells, summary and aggregate cells wrap their text.                                   |
| `data-sort-priority`             | attribute |                                 | A sorted header's place in a sort by several columns, from 1.                                             |
| `data-count`                     | attribute |                                 | The number of dragged rows, on the drag preview.                                                          |
| `data-variant`                   | attribute | `loading`, `empty`, `error`     | Which notice the notice row shows.                                                                        |
| `data-sort-direction`            | attribute | `ascending`, `descending`       | The sorted column's direction (React Aria).                                                               |
| `data-resizable-direction`       | attribute | `left`, `right`, `both`         | Which ways a column can still be resized (React Aria).                                                    |
| `data-selection-mode`            | attribute | `single`, `multiple`            | The table's selection mode, on rows (React Aria).                                                         |
| `data-key`                       | attribute |                                 | Opaque collection key (React Aria): not the `id`, not for styling.                                        |
| `data-collection`                | attribute |                                 | React Aria's collection identifier; not for styling.                                                      |
| `data-column-index`              | attribute |                                 | A cell's column index (React Aria).                                                                       |
| `data-level`                     | attribute |                                 | A row's or cell's nesting level, from 1 (React Aria).                                                     |
| `data-sticky-header`             | state     | `true`                          | The header stays in view, on the root.                                                                    |
| `data-virtualized`               | state     | `true`                          | Only the rows in view render, on the root.                                                                |
| `data-measured-rows`             | state     | `true`                          | A virtualized table measures each row's height, on the root.                                              |
| `data-reordering`                | state     | `true`                          | The table reorders its rows now, on the root.                                                             |
| `data-empty`                     | state     | `true`                          | The search field has no query (React Aria).                                                               |
| `data-allows-sorting`            | state     | `true`                          | A sortable column header (React Aria).                                                                    |
| `data-allows-reordering`         | state     | `true`                          | A column header whose column can move.                                                                    |
| `data-drop-position`             | state     | `before`, `after`               | The header a dragged column would land beside, and on which side.                                         |
| `data-filtered`                  | state     | `true`                          | A header whose column filters the rows.                                                                   |
| `data-ungrouped`                 | state     | `true`                          | A group row cell over columns without a group.                                                            |
| `data-editing`                   | state     | `true`                          | The cell whose editor is open.                                                                            |
| `data-invalid`                   | state     | `true`                          | The default editor while the column refuses its value.                                                    |
| `data-tree-column`               | state     | `true`                          | A cell of the tree column (React Aria).                                                                   |
| `data-has-child-items`           | state     | `true`                          | A row with nested or detail rows, and its cells (React Aria).                                             |
| `data-expanded`                  | state     | `true`                          | An expanded row and its cells (React Aria).                                                               |
| `data-allows-dragging`           | state     | `true`                          | React Aria's drag support, on every grid: use `data-reordering`.                                          |
| `data-dragging`                  | state     | `true`                          | A row being dragged (React Aria), or a column header whose column drags.                                  |
| `data-drop-target`               | state     | `true`                          | The drop indicator or grid targeted by a drag (React Aria).                                               |
| `data-resizing`                  | state     | `true`                          | A resizer being resized, or a virtualized column (React Aria).                                            |
| `data-selected`                  | state     | `true`                          | A selected row or checked checkbox (React Aria).                                                          |
| `data-indeterminate`             | state     | `true`                          | The header checkbox while some rows are selected (React Aria).                                            |
| `data-disabled`                  | state     | `true`                          | A disabled row, checkbox or drag handle (React Aria).                                                     |
| `data-hovered`                   | state     | `true`                          | Pointer over a row, header, resizer or control (React Aria).                                              |
| `data-pressed`                   | state     | `true`                          | A row, header or control being pressed (React Aria).                                                      |
| `data-focused`                   | state     | `true`                          | A focused grid, header, row, cell or control (React Aria).                                                |
| `data-focus-visible`             | state     | `true`                          | Keyboard focus on a grid, header, row, cell or control (React Aria).                                      |
| `data-focus-visible-within`      | state     | `true`                          | Keyboard focus inside a row (React Aria).                                                                 |
| `data-focus-visible-within-row`  | state     | `true`                          | Keyboard focus inside a cell's row, on the cell (React Aria).                                             |
| `--ui-table-pin-offset`          | property  |                                 | A pinned header's or cell's distance from its edge, in pixels.                                            |
| `--ui-table-row-offset`          | property  |                                 | A static table's pinned row's distance from its edge, in pixels.                                          |
| `--ui-table-covered-start`       | property  |                                 | The height the sticky header and top-pinned rows cover at the scroll area's start, in pixels.             |
| `--ui-table-covered-end`         | property  |                                 | The height the sticky summary and bottom-pinned rows cover at the scroll area's end, in pixels.           |
| `--ui-table-columns`             | property  |                                 | A static table grid's column tracks, for `grid-template-columns`.                                         |
| `--ui-table-span`                | property  |                                 | A group header cell's number of columns.                                                                  |
| `--ui-table-level`               | property  |                                 | A tree column or group header cell's nesting level, from 1.                                               |

## Host-owned workflows

Table provides row selection and single-cell editing. [`TableWorkflowComposition` and `FormulaBarComposition`](../labs/src/composition-editors-grid.tsx) show how a host builds bulk actions, chooses which rows to export and edits a value outside the grid. The host owns spreadsheet ranges, formulas and clipboard operations. `formatCsv` and `formatTableCsv` format the rows a caller supplies.
