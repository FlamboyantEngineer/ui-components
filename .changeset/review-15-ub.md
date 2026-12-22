---
'@flamboyantengineer/ui-components': minor
---

`CodeBlock`, `TextDiff` and `RedlineCompare` draw a text that arrives after mounting, or a long fold that opens, a few rows at a time, instead of every row once.

`ListView`, `Tree` and `Table` keep what the reader is doing when rows arriving, leaving or being filtered carry them over or under 100 rows: the text typed in a row's field, an open cell editor, a row's menu and a column's filter stay, and the collection starts or stops virtualizing once focus leaves the control.

A long `ListView`, `Tree`, `Table` or `Board` cell keeps the reader at their row when it is resized, hidden and shown again, or starts or stops virtualizing; keeps focus on the next row when the focused one leaves at that moment; and no longer scrolls back to its focused row when the page, a wheel turn beside it or code scrolls. A long `Tree` keeps its focused row in view.

A `Table` or `PivotTable` that virtualizes by itself with no `rowHeight` measures its rows, so opened details, tall cells and trailing content keep their height past 100 rows, and a table whose cells wrap virtualizes too. Set `rowHeight` for rows of a fixed height.

A `Tree` or `ListView` row or a `CardGrid` item drops an address that would run as script (`javascript:`), as every other link already did through React.

`TransferList`, `TagGroup`, `FilterBar`, `ConditionBuilder` and `FileUpload` are disabled inside a disabled `Fieldset`, `Form` or `PropertyPanel`, by keyboard and mouse. `FilterBar` and `ConditionBuilder` publish `data-disabled` then.

Dragging across the text of a field inside a `Table`, `Tree` or `ListView` row or a `Board` card that reorders selects the text, and dragging a column resizer resizes the column, instead of moving the row.

A `Tree` with `refreshOnExpand` no longer loads branches again because a filter opened, hid or closed them.

Undo in a `Table` with `editHistory` reverts the last edit even before the host has put it into `rows`, instead of an older one.

The resize slider of a flexible `Table` column says the width the column is drawn at, so a screen reader reads it and a step starts from it.

`revealKey` and `focusKey` of a long `Table` or `Tree` without a bounded height scroll what is around it, or the page, to the row. A row that is there but could not be drawn, as in a hidden panel, resolves the new reason `not-drawn` instead of `missing`.

A `Table` with `persistKey` keeps the order, width and hidden state of a column its host leaves out for a while, when the reader changes the layout meanwhile.

Holding Enter past the save of a `Table` cell leaves the cell closed, and Enter or F2 with a modifier key no longer opens an editor.

The query of a `PropertyPanel` or `PropertyScope` no longer hides or counts the rows in a popover, menu, dialog or drawer opened from one of its rows.

A `DashboardGrid` tile dragged while the provider storage adapter changes is no longer written into the new adapter's layout.
