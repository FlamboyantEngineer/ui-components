---
'@flamboyantengineer/ui-components': patch
---

`Table`, `ListView`, `Menu` and `SelectField`: a row may have the same id as a column, and a row, menu item or option the same id as its section, without taking the page down.

Lists, tables, trees and list boxes: selecting every row of a list with many sections, or of a long table or nested tree that reorders, no longer freezes the page.

`Table`: Escape that drops an input method composition keeps the text typed before it in the search box.

`Table`, `TransferList`, `PropertyPanel` and `FacetList`: Enter in the filter box no longer submits the form around the component.

`Table`: a `rowHeight` or `estimatedRowHeight` that is not a number above 0 takes the default height, instead of taking the page down or drawing no rows.

`ListView`: a `disabledKeys` Set the host changes in place disables and enables its rows again.

`Table`: a page or page size that is not a number shows the page its pagination bar marks, not an empty table.

`Outline`: `expandedKeys` given as an iterator keep their values across renders.

`Table` (column layout, sort by several columns), `PropertyPanel` (expanded sections), `ChatModelPicker`, `useSelectMembership` and the PDF viewer's current match keep the last value the host gave when it stops controlling them, instead of going back to a default.

`Table`: a date filter reads a text with a time and an offset on its day in the provider's time zone, and one with spaces around it on its written day, as `FilterBar` does.

`ListView`: a row that grows by itself in a long list, such as one whose image loads, moves the rows below it instead of covering them.

`Tree` and `ListView`: a long tree or list in a popover that takes its width from its content is 240 pixels wide, instead of shrinking to the title or showing no rows.

`ListView` (and so `TransferList`): the first 20 rows of a long list are in the page the server renders.

Reference stylesheet: a cell of a table with measured rows grows with content that grows inside it, instead of cutting it off.

`Table`: going from the mouse to the keyboard anywhere on the page no longer draws every table on it again; only a table whose columns reorder still draws its headers.

`Table`: selecting a row draws the rows once instead of twice.

`ListView`: a selection or a focus move no longer draws the text of every row again.
