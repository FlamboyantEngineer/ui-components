---
'@flamboyantengineer/ui-components': minor
---

Tables, trees and structured views (review 7, slice C):

- PageUp, PageDown, Home and End move focus inside every list box, grid list, menu, tag group, table and tree without also scrolling the page.
- `Accordion` keeps one section open (`allowsMultipleExpanded` defaults to `false`, and only the first of several expanded keys opens); `AccordionItem` requires `id` and a disclosure without one warns in development. A `PropertyPanel` accordion renders its first default section open on the server.
- `PivotTable` keeps a sort on a value column that is not drawn yet or still loading, is memoized, and its sort handler is stable.
- `Table` draws only the replaced row when one row changes, including pinned rows, and no row for new column widths; focus returns to the cell after a popup editor commits, and to the filter button after its dialog closes.
- `Outline` does not report its first reading at mount, holds a followed entry until its reveal scroll ends, and redraws only the entries whose marks changed. `onCurrentKeyChange` gets a second argument, `{ reason: 'scroll' | 'follow' }` (`OutlineCurrentChange`).
- `RelationMatrix` keeps its measured row height when the measured row scrolls out of the window, and a toggled relation draws only its row.
- `SearchPane` starts a new search with no current result after the last match was replaced.
- `TransferList`'s chosen side no longer redraws while the available side changes with reordering on.
- `FacetList` reveals long facets 100 values at a time (and a search showing more than 100 matches), and its options no longer redraw on their own account.
