---
'@flamboyantengineer/ui-components': minor
---

`Table`: `onCellsChange` may answer `false`, or a promise of it, to refuse the edits it was given. The edit history leaves a refused edit out, so undo goes back to the value the cell held and never reports the refused one. `TableEditAnswer` names the answer.

`Table`: the select-all checkbox is disabled on an empty, loading or failed table and where every row is disabled, and Control or Command with A selects nothing there, so rows that load later no longer arrive selected.

`Table`: a column's `set` filter is a facet list. It shows ten values, folds more behind "show more" with the ticked ones first, and has a search above ten, so a column of thousands of distinct values opens and ticks at once.

`Table`: the fields of the column filters load apart from the table, once the reader points at or focuses a filter button, so a page with a table downloads less at first.

`FacetList` and the people of a `FilterBar` person field: a search finds values that hold every word typed, in any order and without accents, as every other filter in the library does.

`Table`: a table whose columns reorder no longer draws its headers and cells again when the reader changes between pointer and keyboard.
